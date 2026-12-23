import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {quote} from './index.js'

const html = readFileSync(new URL('./calculator.html', import.meta.url), 'utf8')
const script = html.match(/<script>([\s\S]+?)<\/script>/)[1]
const defaults = Array.from(html.matchAll(/<input\b[^>]*\bvalue="([^"]+)"/g), match => Number(match[1]))
const quoteImport = "import { quote } from '@harunrehman91/quote-minor'\n"
const vmOptions = {timeout: 1000, contextCodeGeneration: {strings: false, wasm: false}}

function element() {
  return {
    children: [],
    append(child) { this.children.push(child) },
    replaceChildren() { this.children = [] },
    textContent: ''
  }
}

function checkExample(inputs, expected) {
  assert.equal(inputs.length, 4)
  const elements = Object.fromEntries(['dl', 'pre', 'form', '#caption', '#result'].map(key => [key, element()]))
  const document = {
    querySelector: key => elements[key],
    querySelectorAll: key => key === 'input' ? inputs.map(valueAsNumber => ({valueAsNumber})) : [],
    createElement: element
  }
  runInNewContext(script, {document}, vmOptions)
  const rows = Object.fromEntries(elements.dl.children.map(row => row.children.map(cell => cell.textContent)))
  assert.equal(rows['Combined total'], expected.combined)
  assert.equal(rows['Split total'], expected.split)

  const example = elements.pre.textContent
  assert.ok(example.startsWith(quoteImport))
  const output = []
  runInNewContext(example.slice(quoteImport.length), {
    quote,
    console: {log: value => output.push(JSON.parse(JSON.stringify(value)))}
  }, vmOptions)
  assert.deepEqual(output, [expected])
  return example
}

test('calculator example reproduces both default and zero-rate totals', () => {
  checkExample(defaults, {combined: 3, split: 4})
  checkExample([2, 1, 0, 0], {combined: 2, split: 2})
})

test('calculator example remains compact for 1000 separate lines', () => {
  const example = checkExample([1000, 1, 0, 5000], {combined: 1500, split: 2000})
  assert.match(example, /Array\.from\(/)
  assert.ok(example.length < 500)
})
