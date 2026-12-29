import { createNetlifyHandler, handleStep } from '../../lib/tutor-api.mjs'

export default createNetlifyHandler(handleStep)

export const config = {
  path: '/api/step',
}
