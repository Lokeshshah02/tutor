import { createNetlifyHandler, handleChat } from '../../lib/tutor-api.mjs'

export default createNetlifyHandler(handleChat)

export const config = {
  path: '/api/chat',
}
