/**
 * Which topics have a question bank, without loading any of them. Kept free
 * of the YAML parser so the reader can import it cheaply.
 */
const loaders = import.meta.glob<string>('../content/quizzes/*.yaml', {
  query: '?raw',
  import: 'default',
})

const pathFor = (topicId: string) => `../content/quizzes/${topicId}.yaml`

export const hasBank = (topicId: string): boolean => Boolean(loaders[pathFor(topicId)])

export const bankTopicIds = (): string[] =>
  Object.keys(loaders).map((path) => path.replace(/^.*\/([^/]+)\.yaml$/, '$1'))

export const loadBankText = async (topicId: string): Promise<string | null> => {
  const loader = loaders[pathFor(topicId)]
  return loader ? loader() : null
}
