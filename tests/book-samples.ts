import type { Book, Entry } from '../src/domain/books/catalog'

const check: Entry = {
  entryKey: 'check-v', word: 'check',
  meanings: [{ pos: 'v', phonetic: '/tʃek/', text: 'to make sure something is correct',
    translation: '核对', collocations: 'check the details',
    example: { en: 'Please check the date.', zh: '请核对日期。' } }],
}

const provenance = { version: 1, source: 'synthetic', license: 'local-preview', fallbackPolicy: 'none' } as const

export const samples: Book[] = [
  { ...provenance, id: 'travel', title: '日常出行', entries: [check, {
    entryKey: 'record-n', word: 'record',
    meanings: [{ pos: 'n', phonetic: '/ˈrekɔːd/', text: 'a written account of an event',
      translation: '记录', collocations: 'keep a record',
      example: { en: 'Keep a record of your trips.', zh: '记下每次出行。' } }],
  }] },
  { ...provenance, id: 'lab', title: '实验室英语', entries: [check, {
    entryKey: 'record-v', word: 'record',
    meanings: [{ pos: 'v', phonetic: '/rɪˈkɔːd/', text: 'to write down information',
      translation: '记录下来', collocations: 'record the results',
      example: { en: 'Record the temperature.', zh: '记下温度。' } }],
  }] },
]
