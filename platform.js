// Opens a web address or folder in the computer's own browser or file manager (macOS, Windows, Linux)
const { execFile } = require('child_process');
module.exports = function open(target) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [target]]
    : process.platform !== 'win32' ? ['xdg-open', [target]]
    : /^https?:/.test(target) ? ['rundll32', ['url.dll,FileProtocolHandler', target]] : ['explorer', [target]];
  execFile(cmd, args, () => {});
};
