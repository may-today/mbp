import { defineConfig } from 'oxfmt'
import ultracite from 'ultracite/oxfmt'

// Same style as may-today/mayday.blue-mp, where this code came from.
export default defineConfig({
  ...ultracite,
  semi: false,
  singleQuote: true,
  sortImports: true,
})
