import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import css from 'highlight.js/lib/languages/css'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import graphql from 'highlight.js/lib/languages/graphql'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import lua from 'highlight.js/lib/languages/lua'
import nginx from 'highlight.js/lib/languages/nginx'
import protobuf from 'highlight.js/lib/languages/protobuf'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

// Only the languages the topic pages and quiz banks use, so the reader
// doesn't ship highlight.js's other grammars. Each grammar brings its own
// aliases (js/jsx, ts/tsx, html, sh, yml…). Unknown fences show as plain text.
const languages = {
  bash,
  c,
  css,
  dockerfile,
  graphql,
  java,
  javascript,
  json,
  lua,
  nginx,
  protobuf,
  sql,
  typescript,
  xml,
  yaml,
}
Object.entries(languages).forEach(([name, grammar]) => hljs.registerLanguage(name, grammar))
hljs.registerAliases(['jsonc'], { languageName: 'json' })

/**
 * Highlighted HTML for a code block, or null when the language isn't
 * registered. highlight.js escapes the code, so the HTML is safe to inject.
 */
export const highlightCode = (code: string, lang: string | undefined): string | null => {
  if (!lang || !hljs.getLanguage(lang)) return null
  return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
}
