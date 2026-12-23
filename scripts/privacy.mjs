import { createHash } from 'node:crypto'

// Match known private identity variants without checking the original strings into Git.
const denied = new Set([
  '86cc655810c9585b2126e622ebbcacfe8fbddb69d443b500228c160edcb5697c',
  '7c13ac349d83888974719fe1edf8e2edd100aa0feeeaa5ddc2a35bb4c6090296',
  '40ed07c0bf135492da80de8570b65b060f3a1596c4ca08cdef22cbab33c5ff6e',
  'dba94791e166a0031c7ae2aff4a344f3eb2bc55a4967f83060da545d2d77c3d5',
  '0e8c7e5ba8c338013f41204f28ceee0edaebef56e2396f6af9b7f020f343dc49',
  '53b2ca5109e840fc559666b2ee3daac2559acf32a03b1cd23ac3f868c07d25a2',
  '1414e3ae1419065860e04cd6054d7263cf3bf9d33269aa7df97dd87bdf7a9c5f',
  'd916d099a41bf4f5a9d7d8643ba100669f3a6cda7788493a085c459aabdb9692',
  'a71f5a257eb195ac5b95d77c40e88007f11e0337256280173f0efeee1bc5722e',
  '6b7de48d22374e67737ba841f7451b98abf5c351bb788dfca220813e6468e881',
  '6128e408aa9ce61ef9fc25d6c88083a67a49929796a33176e8cd41c9e5619d0d',
])

const pattern = /学历|毕业|本科|学院|大学|公司|集团|薪资|工资|年薪|持仓|债务|欠款|诉讼|仲裁|官司|法律|信用卡|负债|融资余额|手机号|邮箱|联系电话|微信号|instagram|mailto:|tel:\+?[\d-]+|[\w.+-]+@[\w-]+\.[\w.-]+|(?<!\d)1[3-9]\d{9}(?!\d)|(?:[a-z]:\\|\/users\/\d+\/)|(?:github_pat_|ghp_|sk-)[a-z0-9_-]{15,}/i

export function isPrivateText(raw) {
  let value = raw.normalize('NFKC').toLowerCase()
  value = value.replace(/(?:%[\da-f]{2})+/g, str => {
    try { return decodeURIComponent(str) } catch { return str }
  }).replace(/&#(x[\da-f]+|\d+);/gi, (_, n) =>
    String.fromCodePoint(Math.min(0x10ffff, n.startsWith('x') ? parseInt(n.slice(1),16) : Number(n))))
  if (pattern.test(value)) return true
  const tokens = value.replace(/<[^>]+>/g, '').replace(/[\s·_\u200b-\u200d]+/g, '').match(/[a-z0-9-]+|[\p{Script=Han}]+/gu) || []
  for (const token of tokens) {
    const lengths = /^[a-z0-9-]/.test(token) ? [5,6,7,8,10] : [2,3]
    for (const n of lengths) {
      for (let i = 0; i <= token.length - n; i++) {
        if (denied.has(createHash('sha256').update(token.slice(i,i+n)).digest('hex'))) return true
      }
    }
  }
  return false
}

export function assertPublic(text, label) {
  if (isPrivateText(text)) throw new Error('Private text detected in ' + label)
}
