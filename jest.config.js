module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/ordernet/tests/**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  roots: ['<rootDir>'],
  globals: {
    'ts-jest': {
      tsconfig: 'tsconfig.spec.json',
    },
  },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  watchman: false,
  snapshotFormat: {
    escapeString: false,
    printBasicPrototype: true,
  },
  watchPathIgnorePatterns: ['__file_snapshots__'],
  collectCoverage: false,
};
