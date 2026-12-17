-- Ctrl+S in yazi: one terminal pane below yazi, in yazi's directory.
--
-- Three states, keyed off the block that has focus:
--   * a plain yazi block  -> open the pane below it, or retarget the pane that
--                            is already there to yazi's current directory;
--   * the pane itself     -> go back to yazi and zoom it over the pane, which
--                            collapses the pane without ending its shell;
--   * anything else       -> treated like yazi, so the key never dead-ends.
--
-- Loaded by init.lua, which binds the key, and run by the `yazi_pane` action
-- that the yazi plugin calls when Rex is not the one that sees the keypress.

local M = {}

local TERMINAL = "com.superlogical.terminal"
local SHELL_FLAVOR = "com.superlogical.terminal.shell"
-- The label is how the pane is recognised later; yazi is recognised by the
-- program it runs.
local LABEL = "yazi-term"
-- Share of the window kept by the anchor (yazi); the pane gets the rest.
local RATIO = 0.7
local SHELLS = {
  fish = true, bash = true, zsh = true, sh = true, dash = true, nu = true, tmux = true,
}

local function fail(what, err)
  error(what .. ": " .. tostring(err), 0)
end

-- A window's tiled blocks, in layout order.
local function layout_blocks(window)
  local out = {}
  local function walk(node)
    if type(node) ~= "table" then return end
    if node.block_id then
      out[#out + 1] = node.block_id
    elseif node.split then
      walk(node.split.before)
      walk(node.split.after)
    end
  end
  for _, layer in ipairs(window.layers or {}) do
    if layer.kind == "tiled" then walk(layer.layout) end
  end
  return out
end

local function labels(window)
  local out = {}
  for _, layer in ipairs(window.layers or {}) do
    for _, block in ipairs(layer.blocks or {}) do
      out[block.block_id] = block.label
    end
  end
  return out
end

local function window_of(view, block_id)
  for _, window in ipairs(view.windows or {}) do
    for _, id in ipairs(layout_blocks(window)) do
      if id == block_id then return window end
    end
  end
  return nil
end

-- The program the block is running: `foreground` when a program is running
-- inside the shell, `child` otherwise. Its cwd is what that program reports,
-- so for yazi it is the directory yazi is browsing.
local function program(block_id)
  local info, err = rex.block.call(TERMINAL, "process", { block_id = block_id })
  if info == nil then return nil, err end
  local prog = info.foreground or info.child or {}
  return { name = prog.name, cwd = prog.cwd }
end

local function find(view, window, wanted)
  local by_id = labels(window)
  for _, id in ipairs(layout_blocks(window)) do
    local prog = program(id)
    if prog then
      if wanted == "yazi" and prog.name == "yazi" then return id, prog end
      if wanted == "pane" and by_id[id] == LABEL then return id, prog end
    end
  end
  return nil
end

-- Single-quoted fish/bash word: only \ and ' need escaping.
local function shell_quote(text)
  return "'" .. text:gsub("\\", "\\\\"):gsub("'", "\\'") .. "'"
end

local function retarget(block_id, dir)
  local batch = {
    parts = {
      { key = "ctrl+u" },
      { paste = "cd -- " .. shell_quote(dir) },
      { key = "enter" },
    },
  }
  local _, err = rex.block.call(TERMINAL, "input", { block_id = block_id, parts = batch.parts })
  if err ~= nil then return nil, err end
  return true
end

local function open(anchor, dir)
  local created, err = rex.session.new_split{
    anchor_id = anchor,
    direction = "vertical",
    side = "after",
    ratio = RATIO,
    focus = true,
    layout = rex.layout.block{
      flavor = SHELL_FLAVOR,
      label = LABEL,
      options = { cwd = dir },
    },
  }
  if created == nil then fail("split", err) end
  return created.block_ids[1]
end

-- Ctrl+S pressed while the pane has focus: hand the window back to yazi.
local function collapse(yazi_id, pane_id)
  local _, err = rex.session.focus_block{ block_id = yazi_id }
  if err ~= nil then fail("focus", err) end
  _, err = rex.session.zoom_block{ block_id = yazi_id, zoom = true }
  if err ~= nil then fail("zoom", err) end
  return { action = "collapse", yazi = yazi_id, pane = pane_id }
end

-- Ctrl+S pressed with yazi in focus: show the pane, in yazi's directory.
local function reveal(yazi_id, yazi_dir, window, pane_id, pane)
  if pane_id == nil then
    return { action = "open", pane = open(yazi_id, yazi_dir) }
  end

  -- Undo the zoom that hid the pane, if that is where we are.
  if window.tiled_zoomed_block_id ~= nil then
    local _, err = rex.session.zoom_block{ block_id = yazi_id, zoom = false }
    if err ~= nil then fail("zoom", err) end
  end

  local moved = false
  if pane.name and SHELLS[pane.name] and pane.cwd ~= yazi_dir then
    local ok, err = retarget(pane_id, yazi_dir)
    if not ok then fail("input", err) end
    moved = true
  end

  local _, err = rex.session.focus_block{ block_id = pane_id }
  if err ~= nil then fail("focus", err) end
  return { action = moved and "retarget" or "focus", pane = pane_id }
end

-- The active window, or nil.
local function active_window(view)
  for _, candidate in ipairs(view.windows or {}) do
    if candidate.window_id == view.active_window_id then return candidate end
  end
  return view.windows and view.windows[1] or nil
end

-- Ctrl+S as a key: handled only where yazi and its pane are, so every other
-- program still receives the key.
function M.on_key(ctx)
  local view = rex.session.view{}
  if view == nil then return false end
  local window = active_window(view)
  if window == nil then return false end

  local current = (ctx and ctx.block_id) or window.focused_block_id
  local yazi_id = find(view, window, "yazi")
  if yazi_id == nil then return false end

  local pane_id = find(view, window, "pane")
  if current ~= yazi_id and current ~= pane_id then return false end

  local ok, err = pcall(M.run, ctx, { block_id = current })
  if not ok then
    rex.log("ctrl+s: " .. tostring(err))
    return false
  end
  return true
end

function M.run(ctx, args)
  args = args or {}
  -- The key press comes from whichever block has focus, so that is what decides
  -- the state. A block hint only picks the window, for the case where the call
  -- arrives from outside Rex (the yazi plugin) while another window is active.
  local hint = args.block_id or rex.block_id or (ctx and ctx.block_id)

  local view, err = rex.session.view{}
  if view == nil then return nil, err end

  local window = hint and window_of(view, hint) or nil
  if window == nil then window = active_window(view) end
  if window == nil then
    return nil, "no window to act on"
  end

  local current = window.focused_block_id
  if current == nil then
    return nil, "window " .. tostring(window.window_id) .. " has no focused block"
  end
  local yazi_id, yazi = find(view, window, "yazi")
  local pane_id, pane = find(view, window, "pane")

  -- The pane has focus: collapse it behind a zoomed yazi.
  if pane_id == current then
    if yazi_id == nil then
      -- yazi is gone, so nothing to return to; close the pane instead.
      local _, close_err = rex.block(pane_id):close{}
      if close_err ~= nil then fail("close", close_err) end
      return { action = "close", pane = pane_id }
    end
    return collapse(yazi_id, pane_id)
  end

  -- yazi (or something else) has focus: the pane follows yazi's directory.
  if yazi_id ~= nil then
    return reveal(yazi_id, yazi.cwd, window, pane_id, pane)
  end

  -- No yazi in this window, so anchor on the focused block and use its cwd.
  local current_prog = program(current) or {}
  return reveal(current, current_prog.cwd or ".", window, pane_id, pane)
end

-- init.lua requires this file for the key binding. The yazi plugin runs the
-- same file with `rex do`, which is the only place rex.args exists.
if rex.args ~= nil then
  return M.run(nil, rex.args)
end

return M
