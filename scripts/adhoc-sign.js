// Unsigned Apple Silicon apps are reported as "damaged": give the Mac build a free ad-hoc signature
const { execFileSync } = require('child_process');
module.exports = async c => {
  if (c.electronPlatformName !== 'darwin') return;
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', `${c.appOutDir}/${c.packager.appInfo.productFilename}.app`], { stdio: 'inherit' });
};
