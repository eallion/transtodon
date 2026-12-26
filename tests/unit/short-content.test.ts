import { SHORT_CONTENT_MAX_CHARS, isShortContent } from '../../src/content/short-content';

describe('short content hover threshold', () => {
  it('uses 20 code points after whitespace collapsing', () => {
    expect(SHORT_CONTENT_MAX_CHARS).toBe(20);
    expect(isShortContent('')).toBe(true);
    expect(isShortContent('   ')).toBe(true);
    expect(isShortContent('ok')).toBe(true);
    expect(isShortContent('👍')).toBe(true);
    expect(isShortContent('Hello world')).toBe(true);
    expect(isShortContent('Hello world, this is a test post.')).toBe(false);
    expect(isShortContent('你好，世界！这是一个中文句子，用来测试短内容阈值。')).toBe(false);
    expect(isShortContent('你好')).toBe(true);
    expect(isShortContent('a'.repeat(19))).toBe(true);
    expect(isShortContent('a'.repeat(20))).toBe(false);
    expect(isShortContent('a'.repeat(10) + '   ' + 'b'.repeat(10))).toBe(false);
  });
});
