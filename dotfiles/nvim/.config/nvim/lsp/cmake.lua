-- Based-on: https://github.com/neovim/nvim-lspconfig/blob/a532fe0beed436b1836065a3fc2eaa56eb245335/lsp/neocmake.lua

return {
    cmd = { 'neocmakelsp', 'stdio' },
    filetypes = { 'cmake' },
    root_markers = { '.neocmake.toml', '.git', 'build', 'cmake' },
}
