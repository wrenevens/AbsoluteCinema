import { describe, expect, it } from 'vitest';
import { youtubeVideoId } from './youtube';

const id = 'TcMBFSGVi1c';
describe('youtubeVideoId', () => {
  it.each([
    `https://www.youtube.com/watch?v=${id}&t=7`,
    `https://youtu.be/${id}?si=sample`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `https://m.youtube.com/shorts/${id}`,
  ])('extracts a video from %s', (url) => expect(youtubeVideoId(url)).toBe(id));

  it.each([
    `https://youtube.com.evil.example/watch?v=${id}`,
    `https://youtube.com@evil.example/watch?v=${id}`,
    'javascript:alert(1)',
    'https://www.youtube.com/playlist?list=demo',
    'https://youtu.be/not-a-video-id',
  ])('rejects %s', (url) => expect(youtubeVideoId(url)).toBeNull());
});
