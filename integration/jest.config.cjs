module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/*.rules.cjs'],
  transform: { '^.+\\.ts$': '<rootDir>/transform.cjs' },
  testTimeout: 30000,
};
