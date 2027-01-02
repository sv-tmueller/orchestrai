import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

// Files that obey docs/writing-guide.md. Add each file that a change writes again.
const FILES = [
  '.claude/skills/tm-advisor/SKILL.md',
  '.claude/skills/tm-advisor/flow.md',
  '.claude/skills/tm-developer/SKILL.md',
  '.claude/skills/tm-persistent/SKILL.md',
  '.claude/skills/tm-repo-guard/SKILL.md',
  '.claude/skills/tm-reviewer/SKILL.md',
  '.claude/skills/tm-security-audit/SKILL.md',
  '.github/ISSUE_TEMPLATE/plan.md',
  '.github/pull_request_template.md',
  'AGENTS.md',
  'NEW-PROJECT-SETUP.md',
  'README.md',
  'docs/architecture/operating-model.md',
  'docs/writing-guide.md',
]

// Words that are not approved, and what to write as an alternative. "required" is
// not here because "required check" is a name on GitHub.
const WORDS = new Map([
  ['any', 'a different sentence'],
  ['ensure ensures ensured ensuring', 'make sure'],
  ['verify verifies verified verifying', 'make sure, examine'],
  ['confirm confirms confirmed confirming', 'make sure'],
  ['utilize utilizes utilized utilizing', 'use'],
  ['perform performs performed performing', 'do'],
  ['should shall', 'must'],
  ['may might would', 'can'],
  ['need needs needed needing require requires requiring', 'necessary'],
  ['allow allows allowed allowing', 'let, permitted'],
  ['provide provides provided providing', 'give'],
  ['obtain obtains obtained obtaining', 'get'],
  ['modify modifies modified modifying', 'change'],
  ['commence commences commenced commencing', 'start'],
  ['attempt attempts attempted attempting', 'try'],
  ['appropriate', 'applicable'],
  ['additional', 'more'],
  ['however', 'but'],
  ['therefore', 'thus, as a result'],
  ['whether', 'if'],
  ['via', 'through'],
  ['within', 'in'],
  ['upon', 'on'],
].flatMap(([forms, alternative]) => forms.split(' ').map((form) => [form, alternative])))

const CONTRACTION = /\b(?:\w+n['’]t|\w+['’](?:re|ve|ll|d|m)|(?:it|that|there|here|what|who|where|how|let|he|she)['’]s)\b/i

// Splits Markdown into headings, paragraphs and list items. Code blocks, tables
// and block quotes are left out.
function textBlocks(markdown) {
  const blocks = []
  let current = null
  let gap = false
  let fence = null
  for (const line of markdown.split('\n')) {
    const marker = line.match(/^\s*(`{3,}|~{3,})(.*)/)
    if (fence) {
      if (marker?.[1].startsWith(fence) && marker[2].trim() === '') fence = null
      continue
    }
    if (marker) fence = marker[1]
    if (marker || /^\s*(?:$|\||>)/.test(line)) {
      gap = true
      continue
    }
    const heading = line.match(/^#{1,6}\s+(.*)/)
    const item = line.match(/^\s*(?:[-*+]|(\d+)[.)])\s+(?:\[[ xX]\]\s+)?(.*)/)
    if (heading) {
      blocks.push({ text: heading[1] })
      current = null
    } else if (item) {
      current = { text: item[2], item: true, numbered: item[1] !== undefined }
      blocks.push(current)
    } else if (current && (!gap || (current.item && /^\s/.test(line)))) {
      current.text += ` ${line.trim()}`
    } else {
      current = { text: line.trim() }
      blocks.push(current)
    }
    gap = false
  }
  return blocks
}

// Inline code, quoted text and web addresses each count as one word.
const plainText = (text) => text
  .replace(/(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)/g, 'X')
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/<?https?:\/\/[^\s>]*[^\s>.,;:!?)]>?/g, 'X')
  .replace(/"[^"]*"|“[^”]*”/g, 'X')

const countWords = (text) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length

function languageErrors(markdown) {
  const errors = []
  for (const block of textBlocks(markdown)) {
    const text = plainText(block.text)
    if (block.numbered) {
      if (countWords(text) > 20) errors.push(`long item: ${countWords(text)} words, the limit is 20: ${text}`)
    } else {
      // A lowercase letter after a period is an abbreviation, not a new sentence.
      for (const sentence of text.split(/(?<=[.!?][)*_]*)\s+(?![a-z])/)) {
        if (countWords(sentence) > 25) errors.push(`long sentence: ${countWords(sentence)} words, the limit is 25: ${sentence}`)
      }
    }
    if (text.includes(';')) errors.push(`semicolon: ${text}`)
    if (text.includes('—')) errors.push(`em dash: ${text}`)
    const contraction = text.match(CONTRACTION)
    if (contraction) errors.push(`contraction: ${contraction[0]}: ${text}`)
    for (const [word] of text.matchAll(/[A-Za-z]+/g)) {
      const alternative = WORDS.get(word.toLowerCase())
      // "May" with a capital letter is the month.
      if (alternative && word !== 'May') errors.push(`word: "${word}" is not approved, alternative: ${alternative}: ${text}`)
    }
  }
  return errors
}

// A copied file keeps the text of its project. Only its orchestrai header obeys the guide.
const ownText = (markdown) =>
  markdown.match(/<!-- orchestrai header: begin -->\n([\s\S]*?)<!-- orchestrai header: end -->/)?.[1] ?? markdown

const words = (n) => Array(n).fill('word').join(' ')
const kinds = (markdown) => languageErrors(markdown).map((error) => error.split(':')[0])

describe('language checker', () => {
  for (const [name, markdown, expected] of [
    ['a sentence with 26 words', `${words(26)}.`, ['long sentence']],
    ['a long sentence on two lines', `${words(13)}\n${words(13)}.`, ['long sentence']],
    ['a long sentence after a short one', `Short text. W${words(26)}.`, ['long sentence']],
    ['a long bullet', `- ${words(26)}`, ['long sentence']],
    ['a numbered item with 21 words', `1. ${words(21)}.`, ['long item']],
    ['a numbered item with 21 words in two sentences', `1. ${words(11)}. W${words(10)}.`, ['long item']],
    ['a numbered item with 21 words on two lines', `1. ${words(11)}\n   ${words(10)}.`, ['long item']],
    ['a numbered item with 21 words in two paragraphs', `1. ${words(11)}.\n\n   ${words(10)}.`, ['long item']],
    ['a semicolon', 'Stop; then start.', ['semicolon']],
    ['a contraction', "Don't stop.", ['contraction']],
    ['a contraction with a curly apostrophe', 'It’s green.', ['contraction']],
    ['an em dash', 'Stop — then start.', ['em dash']],
    ['a word that is not approved', 'Ensure that it is green.', ['word']],
    ['an error in a heading', '# Stop; start', ['semicolon']],
    ['an error in the text of a link', '[Stop; start](https://example.com)', ['semicolon']],
    ['an error after a code block', '```\ncode\n```\nStop; start.', ['semicolon']],
  ]) {
    test(`finds ${name}`, () => assert.deepEqual(kinds(markdown), expected))
  }

  for (const [name, markdown] of [
    ['a sentence with 25 words', `${words(25)}.`],
    ['two sentences with 25 words each', `${words(25)}. W${words(25)}.`],
    ['a numbered item with 20 words', `1. ${words(20)}.`],
    ['two numbered items with 20 words each', `1. ${words(20)}.\n2. ${words(20)}.`],
    ['bullets below a numbered item', `1. ${words(20)}:\n   - ${words(20)}`],
    ['a paragraph after a numbered item', `1. ${words(20)}.\n\n${words(25)}.`],
    ['a possessive', 'The text of Thomas’s issue and the plan\'s text.'],
    ['a code block', `\`\`\`\nensure; don't — ${words(30)}\n\`\`\``],
    ['a code block in a list', `1. Run this:\n   \`\`\`\n   ensure; ${words(30)}\n   \`\`\``],
    ['inline code', `Run \`ensure; don't — ${words(30)}\`.`],
    ['a table', `| ensure; | don't — ${words(30)} |`],
    ['quoted text', `It says "ensure; don't — ${words(30)}" and “ensure; stop”.`],
    ['a block quote', `> ensure; don't — ${words(30)}`],
    ['the target of a link', '[Text](https://example.com/ensure;a)'],
    ['the month May', 'The date is 5 May 2026.'],
  ]) {
    test(`accepts ${name}`, () => assert.deepEqual(kinds(markdown), []))
  }

  test('examines only the orchestrai header of a copied file', () => {
    const copied = '<!-- orchestrai header: begin -->\nStop; start.\n<!-- orchestrai header: end -->\n\nEnsure it.'
    assert.deepEqual(kinds(ownText(copied)), ['semicolon'])
    assert.deepEqual(kinds(ownText('Ensure it.')), ['word'])
  })
})

for (const file of FILES) {
  test(`${file} obeys the writing guide`, () => {
    assert.deepEqual(languageErrors(ownText(readFileSync(join(root, file), 'utf8'))), [])
  })
}
