import { ssh } from './ssh'

export function createUser(login: string, password: string): void {
  ssh(`snap run platform.cli user remove ${login}`, { throw: false })
  ssh(`snap run platform.cli user add ${login} --password=${password}`)
}
