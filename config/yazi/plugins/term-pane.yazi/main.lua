-- Ctrl+S in yazi: Rex only.
--
-- Normally the key never reaches yazi at all: Rex's own binding in
-- config/rex/init.lua takes it first and opens, focuses, or collapses the pane
-- below. This plugin is the fallback for the case where Rex does not take the
-- key itself, and hands it to the same Lua code. Outside Rex the key does
-- nothing, so tmux is left to Shift+T.
return {
  entry = function()
    local rex_block = os.getenv("REX_BLOCK")
    if rex_block == nil then return end

    local out = Command("rex"):arg({
      "do",
      os.getenv("HOME") .. "/.config/rex/yazi-pane.lua",
      "--args",
      '{"block_id":"' .. rex_block .. '"}',
    }):stdout(Command.PIPED):stderr(Command.PIPED):output()
    if not out.status.success then
      ya.notify({
        title = "Ctrl+S",
        content = (out.stderr or ""):gsub("%s+$", ""),
        level = "error",
        timeout = 5,
      })
    end
  end,
}
