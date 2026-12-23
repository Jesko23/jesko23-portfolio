// An all-letter wire format keeps numeric sequences in SHA-256 fingerprints
// distinct from phone numbers in the published release file.
function mapHashes(value, convert) {
  if (typeof value === 'string') {
    if (!/^[a-p0-9]{64}$/.test(value)) throw new Error('Unexpected fingerprint')
    return convert(value)
  }
  return Object.fromEntries(Object.entries(value).map(([key, row]) =>
    [key.length === 64 ? convert(key) : key, mapHashes(row, convert)]))
}

export function pack(state) {
  const encode = hash => hash.replace(/[0-9]/g, digit => String.fromCharCode(103 + Number(digit)))
  return {...state, encoding:'alpha16', fingerprints:mapHashes(state.fingerprints, encode)}
}

export function unpack(state) {
  if (!state.encoding) return state
  if (state.encoding !== 'alpha16') throw new Error('Unsupported release encoding')
  const decode = hash => hash.replace(/[g-p]/g, letter => String(letter.charCodeAt(0) - 103))
  const {encoding, ...rest} = state
  return {...rest, fingerprints:mapHashes(state.fingerprints, decode)}
}
