// src/utils/chatMarkdown.js
// Markdown de las respuestas de Nexa (asistente interno) a HTML para el chat.
// Instancia propia de Marked, sin HTML crudo (se escapa todo "<" antes de
// procesar) ni enlaces que no sean http(s), mailto o rutas internas: el texto
// lo escribe un modelo de IA y puede traer contenido de datos del usuario.
import { Marked } from 'marked';

const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const chatMarked = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html({ text }) {
      return escapeHtml(text);
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (!/^(https?:|mailto:|\/(?!\/))/i.test(href || '')) return text;
      const external = /^https?:/i.test(href);
      return `<a href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}${title ? ` title="${escapeHtml(title)}"` : ''}>${text}</a>`;
    },
    image({ text }) {
      return escapeHtml(text);
    },
  },
});

export const renderChatMarkdown = (md) => chatMarked.parse(String(md || '').replace(/</g, '&lt;'));
