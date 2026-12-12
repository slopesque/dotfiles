-- See-also: https://github.com/ejgallego/coq-lsp/

vim.filetype.add({ extension = { v = "coq" } })

---@type vim.lsp.Config
return {
    cmd = { "coq-lsp" },
    filetypes = { "coq" },
    root_markers = { "_CoqProject", ".git" },
}
