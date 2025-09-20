const { toMatchFile } = require('jest-file-snapshot');
const { format } = require('pretty-format');

const toSerializable = (value) => {
  if (typeof value === 'string' || Buffer.isBuffer(value)) {
    return value;
  }

  return `${format(value, { min: false })}\n`;
};

expect.extend({
  toMatchFileSnapshot(received, filepath, options) {
    return toMatchFile.call(this, toSerializable(received), filepath, options);
  },
});
