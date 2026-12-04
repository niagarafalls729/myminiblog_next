// Tailwind CSS v4 부터는 @tailwindcss/postcss 플러그인을 쓴다.
// (autoprefixer 는 Tailwind v4 에 포함되어 있어서 따로 쓰지 않는다.)
module.exports = {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};
