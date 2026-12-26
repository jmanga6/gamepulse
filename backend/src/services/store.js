export function createStore() {
  const history = []
  return {
    history,
    record(sample) {
      history.push(sample)
      if (history.length > 3600) history.shift()
    },
  }
}
