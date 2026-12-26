// Draft fixture. Only computes over the three explicit inputs.
const bounds = { characterCount: 100000, charactersPerMinute: 1200, targetSeconds: 86400 }

function run(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).length !== Object.keys(bounds).length ||
      Object.entries(bounds).some(([key, max]) => !Object.prototype.hasOwnProperty.call(input, key) ||
        !Number.isSafeInteger(input[key]) || input[key] < 1 || input[key] > max)) {
    return { status: 'invalid_input' }
  }
  const { characterCount, charactersPerMinute, targetSeconds } = input
  const budget = Math.floor(charactersPerMinute * targetSeconds / 60)
  return {
    status: 'ok',
    data: {
      estimatedSeconds: Math.ceil(characterCount * 60 / charactersPerMinute),
      excessCharacters: Math.max(0, characterCount - budget)
    }
  }
}

module.exports = { run }
