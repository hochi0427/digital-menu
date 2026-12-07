import Groq from 'groq-sdk'
import { createMenuApi } from './app.js'

const apiKey = process.env.GROQ_API_KEY?.trim()
const client = apiKey ? new Groq({ apiKey, timeout: 60000, maxRetries: 0 }) : null

createMenuApi(client).listen(3001, '127.0.0.1')
 .on('listening', () => {
  console.log('Menu extraction API listening at http://127.0.0.1:3001')
  if (!client) console.warn('GROQ_API_KEY is not set. Add it to .env and restart the backend to enable extraction.')
 })
 .on('error', error => {
  console.error(`Could not start the menu extraction API: ${error.message}`)
  process.exitCode = 1
 })
