-- Use explicit filenames so the same files work on GitHub Pages and offline.
function Link(link)
  local dest = link.target
  if not dest:match("^%a[%w+.-]*:") and not dest:match("^/") and dest:sub(-1) == "/" then
    link.target = dest .. "index.html"
  end
  return link
end
