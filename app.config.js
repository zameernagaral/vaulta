const { publicEnv } = require('./src/services/publicEnv');

// Reject unsafe values before Metro inlines them. Never echo a rejected value.
module.exports = ({ config }) => {
  for (const [name, value] of Object.entries(process.env)) {
    if (!name.startsWith('EXPO_PUBLIC_')) continue;
    if (name === 'EXPO_PUBLIC_PROJECT_ROOT' && value === __dirname) continue;
    if (!Object.hasOwn(publicEnv.shape, name) || !publicEnv.shape[name].safeParse(value).success) {
      throw new Error('Invalid public environment variable: ' + name);
    }
  }
  return config;
};
