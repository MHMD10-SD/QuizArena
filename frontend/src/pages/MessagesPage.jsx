import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useParams } from 'react-router';
import { messageApi } from '../api/endpoints';
import { ChatBubble, ChatComposer, ChatList } from '../components/chat';
import { EmptyState, ErrorAlert, LoadingBlock, PageHeader } from '../components/ui';
import { useApiData } from '../hooks/useApiData';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { usePolling } from '../hooks/usePolling';
import { formatDate } from '../utils/format';
import { lastReceivedId, mergeMessages, unreadMessages } from '../utils/messages';
import { plainText } from '../utils/richText';
import { inputClass } from '../utils/styles';

const THREAD_POLL_MS = 4000;
const LIST_POLL_MS = 15000;
const SEARCH_FROM = 9; // contacts

function ContactLink({ contact }) {
  const { t } = useI18n();
  const last = contact.last_message;
  return (
    <NavLink
      to={`/messages/${contact.user_id}`}
      className={({ isActive }) =>
        `flex items-center gap-3 border-l-4 px-4 py-3 transition-colors ${
          isActive ? 'border-brand-600 bg-brand-50' : 'border-transparent hover:bg-ink-50'
        }`
      }
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink-900">{contact.name}</span>
        <span
          className={`block truncate text-sm ${contact.unread > 0 ? 'font-semibold text-ink-800' : 'text-ink-500'}`}
        >
          {last
            ? `${last.mine ? `${t('messages.me')} ` : ''}${plainText(last.content)}`
            : t('messages.neverWritten')}
        </span>
      </span>
      {contact.unread > 0 && (
        <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">
          {contact.unread}
          <span className="sr-only"> {t('messages.unread')}</span>
        </span>
      )}
    </NavLink>
  );
}

function ContactList({ contacts }) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const wanted = search.trim().toLowerCase();
  const shown = contacts.filter((contact) => contact.name.toLowerCase().includes(wanted));
  return (
    <>
      {contacts.length >= SEARCH_FROM && (
        <div className="p-3">
          <input
            type="search"
            aria-label={t('messages.search')}
            placeholder={t('messages.search')}
            className={inputClass}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      )}
      <ul className="divide-y divide-ink-100">
        {shown.map((contact) => (
          <li key={contact.user_id}>
            <ContactLink contact={contact} />
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="p-4 text-sm text-ink-500">{t('messages.noMatch')}</p>}
    </>
  );
}

function Thread({ userId, onChange }) {
  const { t } = useI18n();
  const location = useLocation();
  const [quiz, setQuiz] = useState(location.state?.quiz ?? null); // { id, title }
  const [pending, setPending] = useState(null); // message being sent, shown right away
  const [sendError, setSendError] = useState(null);
  const { data, error, loading, reload, setData } = useApiData(
    () => messageApi.thread(userId),
    [userId],
  );
  const messages = data?.messages ?? [];
  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  const receivedId = lastReceivedId(messages);

  const add = (incoming) =>
    setData((thread) => ({ ...thread, messages: mergeMessages(thread.messages, incoming) }));

  usePolling(
    async () => {
      try {
        const fresh = await messageApi.thread(userId, lastId);
        if (fresh.messages.length) {
          add(fresh.messages);
          onChange();
        }
      } catch {
        // Tried again at the next tick. A 401 has already logged the user out.
      }
    },
    THREAD_POLL_MS,
    Boolean(data),
  );

  // What is on screen has been read.
  useEffect(() => {
    if (!receivedId) return;
    messageApi
      .markRead(userId, receivedId)
      .then(onChange)
      .catch(() => {}); // only the badge is late
  }, [userId, receivedId, onChange]);

  async function send(content) {
    setPending(content);
    setSendError(null);
    try {
      add([await messageApi.send(userId, content, quiz?.id)]);
      setQuiz(null);
      onChange();
      return true;
    } catch (err) {
      setSendError(err);
      return false;
    } finally {
      setPending(null);
    }
  }

  if (loading && !data) return <LoadingBlock />;
  if (error && !data)
    return (
      <div className="p-5">
        <ErrorAlert error={error} onRetry={reload} />
      </div>
    );

  return (
    <>
      <header className="border-b border-ink-200 px-5 py-4">
        <Link to="/messages" className="text-sm font-semibold text-brand-600 lg:hidden">
          {t('messages.back')}
        </Link>
        <h2 className="text-lg font-bold text-ink-900 max-lg:mt-1">{data.contact.name}</h2>
        <p className="text-sm text-ink-500">{t(`roles.${data.contact.role}`)}</p>
      </header>
      <ChatList follow={`${lastId}-${pending ?? ''}`} className="min-h-72 flex-1 lg:h-[26rem]">
        {messages.length === 0 && !pending && (
          <p className="py-10 text-center text-sm text-ink-500">
            {t('messages.firstMessage', { name: data.contact.name })}
          </p>
        )}
        {messages.map((message) => (
          <ChatBubble
            key={message.id}
            mine={message.mine}
            text={message.content}
            label={message.quiz_title && t('messages.about', { title: message.quiz_title })}
            footer={formatDate(message.created_at)}
          />
        ))}
        {pending && <ChatBubble mine text={pending} footer={t('messages.sending')} />}
      </ChatList>
      <div className="border-t border-ink-200 p-4">
        {sendError && (
          <div className="mb-3">
            <ErrorAlert error={sendError} title={t('messages.sendFailed')} />
          </div>
        )}
        {quiz && (
          <p className="mb-2 flex items-center gap-2 text-sm text-ink-600">
            <span className="min-w-0 truncate">{t('messages.about', { title: quiz.title })}</span>
            <button
              type="button"
              onClick={() => setQuiz(null)}
              className="shrink-0 font-semibold text-brand-600 hover:underline"
            >
              {t('messages.removeQuiz')}
            </button>
          </p>
        )}
        <ChatComposer
          id="message-input"
          placeholder={t('messages.placeholder')}
          sendLabel={t('messages.send')}
          onSend={send}
        />
      </div>
    </>
  );
}

/** Private messages: students with their teachers, teachers with their students. */
export function MessagesPage() {
  const { userId } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const {
    data: contacts,
    error,
    loading,
    reload,
    setData,
  } = useApiData(() => messageApi.list(), []);

  // Keeps the list and the menu badge up to date, silently.
  const [refresh] = useState(() => async () => {
    try {
      const fresh = await messageApi.list();
      setData(fresh);
      unreadMessages.set(fresh.reduce((total, contact) => total + contact.unread, 0));
    } catch {
      // Tried again at the next tick
    }
  });
  usePolling(refresh, LIST_POLL_MS);

  if (loading && !contacts) return <LoadingBlock />;
  if (error && !contacts) return <ErrorAlert error={error} onRetry={reload} />;

  const empty = contacts.length === 0 && !userId;
  return (
    <>
      <PageHeader
        title={t('messages.title')}
        subtitle={t(user.role === 'teacher' ? 'messages.introTeacher' : 'messages.introStudent')}
      />
      {empty ? (
        <EmptyState title={t('messages.nobodyTitle')}>
          {t(user.role === 'teacher' ? 'messages.nobodyTeacher' : 'messages.nobodyStudent')}
        </EmptyState>
      ) : (
        <div className="grid overflow-hidden rounded-[20px] border border-ink-200 bg-white lg:grid-cols-[320px_minmax(0,1fr)]">
          <nav
            aria-label={t('messages.contacts')}
            className={`max-h-[36rem] overflow-y-auto border-ink-200 lg:border-r ${userId ? 'hidden lg:block' : ''}`}
          >
            <ContactList contacts={contacts} />
          </nav>
          <section
            aria-label={t('messages.thread')}
            className={`flex min-w-0 flex-col ${userId ? '' : 'hidden lg:flex'}`}
          >
            {userId ? (
              <Thread key={userId} userId={userId} onChange={refresh} />
            ) : (
              <p className="m-auto p-8 text-center text-ink-500">{t('messages.choose')}</p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
