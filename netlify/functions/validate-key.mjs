import { createNetlifyHandler, handleValidateKey } from '../../lib/tutor-api.mjs'

export default createNetlifyHandler(handleValidateKey)

export const config = {
  path: '/api/validate-key',
}
