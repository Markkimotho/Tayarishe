module.exports = ({ config }) => {
  const profile = process.env.EAS_BUILD_PROFILE || process.env.EXPO_PUBLIC_RELEASE_CHANNEL;
  if (profile === 'production' || profile === 'preview') {
    const url = new URL(process.env.EXPO_PUBLIC_API_URL || 'http://localhost');
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
        /(^|\.)(example\.(com|net|org)|localhost|test|invalid|local)$|^127\.|^0\.0\.0\.0$|^\[::1\]$/i.test(url.hostname)) {
      throw new Error('Provide an HTTPS API origin for the selected release environment.');
    }
  }
  return config;
};
