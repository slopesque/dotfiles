--
-- Less boring shortcuts
--

-- Esc+Esc --> Exit terminal mode (shortcut)
vim.keymap.set(
    "t",
    "<Esc><Esc>",
    "<C-\\><C-n>",
    { desc = "Exit terminal mode" }
)

-- CTRL+<hjikl> --> Switch focused window (shortcut)
vim.keymap.set(
    "n",
    "<C-h>",
    "<C-w><C-h>",
    { desc = "Move focus to the left window" }
)
vim.keymap.set(
    "n",
    "<C-l>",
    "<C-w><C-l>",
    { desc = "Move focus to the right window" }
)
vim.keymap.set(
    "n",
    "<C-j>",
    "<C-w><C-j>",
    { desc = "Move focus to the lower window" }
)
vim.keymap.set(
    "n",
    "<C-k>",
    "<C-w><C-k>",
    { desc = "Move focus to the upper window" }
)

vim.keymap.set(
    "n",
    "<Tab>",
    "<cmd>tabnext<CR>",
    { desc = "Switch to next tab" }
)

vim.keymap.set(
    "n",
    "<S-Tab>",
    "<cmd>tabnew<CR>",
    { desc = "Create a new tab" }
)

vim.keymap.set(
    "n",
    "<C-Tab>",
    "<cmd>tabclose<CR>",
    { desc = "Close the current tab" }
)

--
-- Utilitaries
--

-- <Esc> --> Clear all search result highlights
vim.keymap.set(
    "n",
    "<Esc>",
    "<cmd>nohlsearch<CR>",
    { desc = "Clear all search highlights" }
)

vim.keymap.set(
    "n",
    "<leader>t",
    "<cmd>vs<CR><cmd>terminal<CR><cmd>startinsert<CR>",
    { desc = "Open a new terminal window" }
)

vim.keymap.set(
    "n",
    "<leader>p",
    "<cmd>vs<CR><cmd>terminal pi<CR><cmd>startinsert<CR>",
    { desc = "Start a coding agent" }
)

vim.keymap.set(
    "n",
    "<leader>t<Tab>",
    "<cmd>tabnew<CR><cmd>terminal<CR><cmd>startinsert<CR>",
    { desc = "Open a new terminal window (in a new tab)" }
)

vim.keymap.set(
    "n",
    "<leader>p<Tab>",
    "<cmd>tabnew<CR><cmd>terminal pi<CR><cmd>startinsert<CR>",
    { desc = "Start a coding agent (in a new tab)" }
)

--
-- Format
--

vim.keymap.set(
    "n",
    "<leader>lf",
    "<cmd>Format<CR>",
    {
        desc = "Format buffer"
    }
)

vim.keymap.set(
    "n",
    "<leader>lF",
    "<cmd>ToggleAutoFormat<CR>",
    {
        desc = "Toggle autoformat"
    }
)
--
-- Git
--

vim.keymap.set(
    "n",
    "<leader>ga",
    "<cmd>GitAdd<CR>",
    { desc = "Stage the current file to Git" }
)

vim.keymap.set(
    "n",
    "<leader>gc",
    "<cmd>GitCommit false<CR>",
    { desc = "Commit changes" }
)

vim.keymap.set(
    "n",
    "<leader>gC",
    "<cmd>GitCommit true<CR>",
    { desc = "Amend commit with staged changes" }
)

vim.keymap.set(
    "n",
    "<leader>gl",
    "<cmd>GitLog<CR>",
    { desc = "Display Git history" }
)

vim.keymap.set(
    "n",
    "<leader>gr",
    function()
        vim.notify(
            "Did you mean to request a file reset ? Use <leader>gR !",
            vim.log.levels.WARN
        )
    end,
    { desc = "Nothing (raise a warning for reset)" }
)

vim.keymap.set(
    "n",
    "<leader>gR",
    "<cmd>GitRestore<CR>",
    { desc = "Reset the current file to last Git state" }
)

vim.keymap.set(
    "n",
    "<leader>gu",
    "<cmd>GitUnstage<CR>",
    { desc = "Unstage the current file from Git" }
)

--
-- Spelling Assistance
--

local function toggle_spell(enable, language)
    vim.opt_local.spell = enable
    vim.opt_local.spelllang = language or ""
end

vim.keymap.set(
    "n",
    "<leader>see",
    function()
        toggle_spell(true, "en_us")
    end,
    { desc = "Enable spelling checker for English" }
)

vim.keymap.set(
    "n",
    "<leader>sef",
    function()
        toggle_spell(true, "fr_fr,en_us")
    end,
    { desc = "Enable spelling checker for French" }
)

vim.keymap.set(
    "n",
    "<leader>se/",
    function()
        local language = vim.ui.input()
        toggle_spell(true, language)
    end,
    { desc = "Enable spelling checker for a custom language" }
)

vim.keymap.set(
    "n",
    "<leader>sd",
    function()
        toggle_spell(false)
    end,
    { desc = "Disable spelling checker" }
)

vim.keymap.set(
    "n",
    "<leader>sc",
    "z=",
    { desc = "Correct word spelling" }
)

vim.keymap.set(
    "n",
    "<leader>sa",
    "zG",
    { desc = "Add word as a good spell in memory" }
)

--
-- Fuzzy-finder
--

local picker_key = "<Space>z"

-- Bind a picker to the current Neovim keymap.
--
-- Any picker can be activated using the <Space><Space> key combination, along
-- with the dedicated key for the picker.
--
-- @param key string The key combination associated with the picker
-- @param picker string The picker to run
-- @param desc string An elegant description for the new picker keymap
local function bind_picker(key, picker, desc)
    vim.keymap.set(
        "n",
        picker_key .. key,
        "<cmd>Fzf" .. picker .. "<CR>",
        { desc = desc }
    )
end

bind_picker("b", "Buffers", "Open Buffers Fuzzy-Finder")
bind_picker("f", "Files", "Open Files Fuzzy-Finder")
bind_picker("g", "Grep", "Open Grep Pattern Fuzzy-Finder")
bind_picker("h", "Help", "Open Help Pages Fuzzy-Finder")

--
-- Applications
--

vim.keymap.set(
    "n",
    "<leader>f",
    "<cmd>FilesManager<CR>",
    { desc = "Run the file manager" }
)

vim.keymap.set(
    "n",
    "<leader>af",
    "<cmd>Fastfetch<CR>",
    { desc = "Run Fastfetch" }
)

vim.keymap.set(
    "n",
    "<leader>ao",
    "<cmd>Onefetch<CR>",
    { desc = "Run Onefetch" }
)
