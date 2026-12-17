-- Rex configuration.
--
-- Ctrl+S opens the terminal pane below yazi, in yazi's directory, and brings it
-- back when the pane already has focus. The logic lives in yazi-pane.lua, which
-- is also a `rex do` script, so the yazi plugin reaches the same code when Rex
-- is not the one that sees the keypress.

local yazi_pane = require("yazi-pane")

-- Ctrl+S: one terminal pane below yazi.
-- A function binding rather than an action, because the key must still reach
-- the terminal everywhere yazi and its pane are not: returning false passes
-- Ctrl+S on to the focused program, as if it were never bound.
rex.bind("ctrl+s", function(ctx)
  return yazi_pane.on_key(ctx)
end)

-- tmux-style pane focus: Ctrl+h/j/k/l move left/down/up/right.
rex.bind("ctrl+h", "pane.focus", { direction = "left" })
rex.bind("ctrl+j", "pane.focus", { direction = "down" })
rex.bind("ctrl+k", "pane.focus", { direction = "up" })
rex.bind("ctrl+l", "pane.focus", { direction = "right" })
