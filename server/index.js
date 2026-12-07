import Groq from 'groq-sdk'
import { createMenuApi } from './app.js'

const apiKey = process.env.GROQ_API_KEY?.trim()
const client = apiKey ? new Groq({ apiKey, timeout: 60000, maxRetries: 0 }) : null
const hosted = process.env.RENDER === 'true'
const port = Number(process.env.PORT || (hosted ? 10000 : 3001))
const host = hosted ? '0.0.0.0' : '127.0.0.1'
const allowedOrigin = process.env.ALLOWED_ORIGIN?.trim()

createMenuApi(client, {}, { hosted, allowedOrigin }).listen(port, host)
 .on('listening', () => {
  console.log(`Menu extraction API listening at http://${host}:${port}`)
  if (!client) console.warn('Set the server environment variable GROQ_API_KEY to enable extraction.')
  if (hosted && !allowedOrigin) console.warn('Set ALLOWED_ORIGIN to enable extraction from the hosted dashboard.')
 })
 .on('error', error => {
  console.error(`Could not start the menu extraction API: ${error.message}`)
  process.exitCode = 1
 })
