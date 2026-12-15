const target = 'http://127.0.0.1:3000';

export const devApiProxy = {
  '^/api(?:/|\\?|$)': target,
  '^/uploads/(?:products|categories|content)(?:/|\\?|$)': target,
};
