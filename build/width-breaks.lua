-- Allow a long inline equality to wrap between terms on a phone. Keep its
-- original LaTeX in a single expression in the editable source. This filter
-- is used only on the p-widths database. Skip math with environments or
-- paired delimiters that would have to span two independent MathML runs.
function Math(node)
  local s = node.text
  if node.mathtype ~= "InlineMath" or #s < 23 or not s:find("=",1,true)
     or s:find("\\left",1,true) or s:find("\\right",1,true)
     or s:find("\\begin",1,true) then return nil end
  local depth, start, chunks = 0, 1, {}
  for i = 1, #s do
    local c = s:sub(i,i)
    if s:sub(i-1,i-1) ~= "\\" then
      if c == "{" then depth=depth+1
      elseif c == "}" then depth=depth-1
      elseif c == "=" and depth == 0 and i>start then
        table.insert(chunks,s:sub(start,i-1))
        start=i
      end
    end
  end
  if depth ~= 0 or #chunks==0 then return nil end
  table.insert(chunks,s:sub(start))
  local out={}
  for i,part in ipairs(chunks) do
    if i>1 then
      table.insert(out,pandoc.RawInline("html","<wbr>"))
      part="{}"..part
    end
    table.insert(out,pandoc.Math("InlineMath",part))
  end
  return out
end
