import { useId } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

const components: Components = {
  a: ({ href, title, children }) =>
    href ? (
      <a href={href} title={title} referrerPolicy="no-referrer">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  table: ({ children }) => (
    <div className="chat-page__table-scroll" tabIndex={0} role="region" aria-label="Bảng dữ liệu">
      <table>{children}</table>
    </div>
  ),
};

export function ChatMarkdown({ content }: { content: string }) {
  const id = useId();

  return (
    <div className="chat-page__markdown">
      <Markdown
        components={components}
        remarkPlugins={[remarkGfm]}
        remarkRehypeOptions={{ clobberPrefix: `chat-${id}-` }}
        disallowedElements={['img']}
        skipHtml
      >
        {content}
      </Markdown>
    </div>
  );
}
