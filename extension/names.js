function placeholder(s){
  s=s.replace(/\s*\(\d+\)$/,'').trim()
  if(/^(?:[0-9]{5,}_){1,4}[0-9]{5,}(?:_[a-z]{1,3})?$/i.test(s)||/^(?:image|download|img|photo)[_-][a-f0-9]{8,}$/i.test(s))return true
  if(/^(?:fb[_ -]?img|received|messenger|photo|image|attachment|download|screenshot|img|file|media|signal|whatsapp image|chatgpt image)[_ -]+(?:[\d_ .():-]{5,}|[a-f\d-]{8,}|[a-z\d_-]{16,})$/i.test(s))return true
  if(/^(?:[0-9]{5,}_){1,4}[0-9]{5,}_[a-z]{1,3}(?:_\d+)?$/i.test(s))return true
  return /^(?:gemini[_ -]*generated[_ -]*image|pinterest[_ -]*download|chatgpt[_ -]*image|dall.e[_ -]*\d)/i.test(s)
    || /^(?:image|img|photo|picture|screenshot|untitled|download|document|file|pin|pinterest|dscn?|pxl|generated|gemini|output|export|blob|scan|attachment|original|copy|[\d._ -])+$/i.test(s)
    || /^(?:(?:image|gemini|download|pin)[-_ ])?(?:[a-f\d-]{16,}|(?=.*\d)(?=.*[a-z])[a-z\d]{18,}|[a-z\d]{8,}_[a-z\d]{8,}_[a-z\d]{8,})$/i.test(s)
}
function clean(s){
 const name=(s||'').normalize('NFKC').match(/[\p{L}\p{N}]+/gu)?.slice(0,9).join('-').toLowerCase().slice(0,76).replace(/-+$/,'')
 return name && !placeholder(name) && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) && /\p{L}{3}/u.test(name) ? name : ''
}
