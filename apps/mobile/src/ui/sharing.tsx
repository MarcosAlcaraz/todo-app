import {
  EMAIL_MAX,
  type InvitationDto,
  type ListDto,
  type ListMemberDto,
  type TaskDto,
} from '@todo/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { dataErrorKey } from '../i18n/errors';
import { assignable, INVITATIONS_REFRESH_MS } from '../lib/sharing';
import { todo, useSession } from '../session-context';
import { Body, Button, ErrorText, Field } from './components';
import { TextField } from './field';
import { font, radius, useTheme } from './theme';
import { Avatar, ChoiceDialog, PromptDialog, SectionTitle } from './todo';

/**
 * «Asignar» in the task screen: search the list's people by email or username and pick one.
 * Hidden while nobody else is in the list (C6.1).
 */
export function AssignSection({
  task,
  list,
  onChange,
}: {
  task: TaskDto;
  list: ListDto | undefined;
  onChange: (task: TaskDto) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [members, setMembers] = useState<ListMemberDto[] | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const shared = (list?.memberCount ?? 0) > 0;
  const listId = list?.id;

  useEffect(() => {
    if (!shared || !listId) return;
    let alive = true;
    todo.lists.members(listId).then(
      (loaded) => alive && setMembers(loaded),
      (e: unknown) => alive && setError(dataErrorKey(e)),
    );
    return () => {
      alive = false;
    };
  }, [shared, listId]);

  if (!shared) return null;

  async function assign(assigneeId: string | null) {
    try {
      onChange(await todo.tasks.update(task.id, { assigneeId }));
      setQuery('');
      setError(null);
    } catch (e) {
      setError(dataErrorKey(e));
    }
  }

  const matches = assignable(members ?? [], query).filter((m) => m.userId !== task.assignee?.id);
  return (
    <>
      <SectionTitle>{t('assign.title')}</SectionTitle>
      {task.assignee ? (
        <View style={styles.row}>
          <Avatar name={task.assignee.username} />
          <Text style={[styles.grow, styles.text, { color: theme.text }]}>
            {t('assign.assignedTo', { name: task.assignee.username })}
          </Text>
          <Button title={t('assign.unassign')} variant="plain" onPress={() => void assign(null)} />
        </View>
      ) : (
        <Body muted>{t('assign.nobody')}</Body>
      )}
      <TextField
        accessibleName={t('assign.search')}
        icon="person-add-outline"
        placeholder={t('assign.placeholder')}
        hint={t('assign.hint')}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={query}
        onChangeText={setQuery}
      />
      {query.trim() !== '' && matches.length === 0 && members && (
        <Body muted>{t('assign.noMatch')}</Body>
      )}
      {query.trim() !== '' &&
        matches.map((m) => (
          <Pressable
            key={m.userId}
            accessibilityRole="button"
            accessibilityLabel={t('assign.pick', { name: m.username })}
            onPress={() => void assign(m.userId)}
            style={({ pressed }) => [
              styles.row,
              styles.option,
              { backgroundColor: theme.surface, borderColor: theme.border },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Avatar name={m.username} />
            <View style={styles.grow}>
              <Text style={[styles.text, { color: theme.text }]}>{m.username}</Text>
              {m.email && <Text style={[styles.small, { color: theme.text2 }]}>{m.email}</Text>}
            </View>
          </Pressable>
        ))}
      {error && <ErrorText>{t(error)}</ErrorText>}
    </>
  );
}

/** Pending invitations at the top of the lists screen; hidden when there are none (C3.1). */
export function Invitations({ onAnswered }: { onAnswered: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [items, setItems] = useState<InvitationDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    todo.invitations.all().then(setItems, () => undefined);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, INVITATIONS_REFRESH_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  if (items.length === 0) return null;

  async function answer(invitation: InvitationDto, accept: boolean) {
    try {
      await (accept
        ? todo.invitations.accept(invitation.listId)
        : todo.invitations.decline(invitation.listId));
      setItems((prev) => prev.filter((i) => i.listId !== invitation.listId));
      setError(null);
      onAnswered();
    } catch (e) {
      setError(dataErrorKey(e));
      load();
    }
  }

  return (
    <View style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.accent }]}>
      <Text style={[styles.heading, { color: theme.text }]}>
        {t('sharing.invitations', { count: items.length })}
      </Text>
      {items.map((invitation) => (
        <View key={invitation.listId} style={styles.invitation}>
          <Text style={[styles.text, { color: theme.text }]}>
            {t('sharing.invitationText', {
              name: invitation.invitedBy ?? t('sharing.someone'),
              list: invitation.listName,
            })}
          </Text>
          <View style={styles.row}>
            <View style={styles.grow}>
              <Button title={t('sharing.accept')} onPress={() => void answer(invitation, true)} />
            </View>
            <View style={styles.grow}>
              <Button
                title={t('sharing.decline')}
                variant="plain"
                onPress={() => void answer(invitation, false)}
              />
            </View>
          </View>
        </View>
      ))}
      {error && <ErrorText>{t(error)}</ErrorText>}
    </View>
  );
}

/**
 * «Personas» of a list, opened from its options: the owner invites, removes people and cancels
 * invitations; a member sees who is in and can leave. `onChanged` gets the refreshed list.
 */
export function usePeopleSheet({
  onChanged,
  onLeft,
  onError,
}: {
  onChanged: (list: ListDto) => void;
  onLeft: (list: ListDto) => void;
  onError: (key: string) => void;
}) {
  const { t } = useTranslation();
  const { state } = useSession();
  const me = state.status === 'signedIn' ? state.user.id : null;
  const [list, setList] = useState<ListDto | null>(null);
  const [members, setMembers] = useState<ListMemberDto[]>([]);
  const [step, setStep] = useState<'people' | 'invite' | null>(null);

  async function refresh(target: ListDto) {
    setMembers(await todo.lists.members(target.id));
    onChanged(await todo.lists.get(target.id));
  }

  function open(target: ListDto) {
    setList(target);
    setMembers([]);
    todo.lists.members(target.id).then(
      (loaded) => {
        setMembers(loaded);
        // The sheet before it closes first; open this one after it.
        setTimeout(() => setStep('people'), 0);
      },
      (e: unknown) => onError(dataErrorKey(e)),
    );
  }

  const owner = list?.role === 'owner';
  const label = (m: ListMemberDto) =>
    `${m.username}${m.email ? ` · ${m.email}` : ''} — ${t(
      m.role === 'owner'
        ? 'sharing.owner'
        : m.status === 'pending'
          ? 'sharing.pending'
          : 'sharing.member',
    )}`;
  const options = [
    ...(owner ? [{ key: 'invite', label: `+ ${t('sharing.invite')}` }] : []),
    ...members.map((m) => ({ key: m.userId, label: label(m) })),
    ...(list && !owner ? [{ key: 'leave', label: t('sharing.leave') }] : []),
  ];

  function remove(target: ListDto, member: ListMemberDto) {
    const pending = member.status === 'pending';
    Alert.alert(
      t(pending ? 'sharing.cancelTitle' : 'sharing.removeTitle', { name: member.username }),
      pending ? undefined : t('sharing.removeBody', { name: member.username }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t(pending ? 'sharing.cancelInvite' : 'sharing.remove'),
          style: 'destructive',
          onPress: () => {
            todo.lists
              .removeMember(target.id, member.userId)
              .then(() => refresh(target))
              .catch((e: unknown) => onError(dataErrorKey(e)));
          },
        },
      ],
    );
  }

  function leave(target: ListDto) {
    if (!me) return;
    Alert.alert(t('sharing.leaveTitle'), t('sharing.leaveBody', { name: target.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('sharing.leave'),
        style: 'destructive',
        onPress: () => {
          todo.lists
            .removeMember(target.id, me)
            .then(() => onLeft(target))
            .catch((e: unknown) => onError(dataErrorKey(e)));
        },
      },
    ]);
  }

  function pick(key: string) {
    if (!list) return;
    if (key === 'invite') return setTimeout(() => setStep('invite'), 0);
    if (key === 'leave') return leave(list);
    const member = members.find((m) => m.userId === key);
    if (owner && member && member.role !== 'owner') remove(list, member);
  }

  const sheets = (
    <>
      <ChoiceDialog
        visible={step === 'people'}
        title={list ? t('sharing.title', { name: list.name }) : ''}
        options={options}
        onPick={pick}
        onClose={() => setStep((s) => (s === 'people' ? null : s))}
      />
      <PromptDialog
        visible={step === 'invite'}
        title={t('sharing.invite')}
        label={t('sharing.inviteLabel')}
        placeholder={t('sharing.invitePlaceholder')}
        hint={t('sharing.inviteHint')}
        confirm={t('sharing.inviteConfirm')}
        onClose={() => setStep((s) => (s === 'invite' ? null : s))}
        onSubmit={async (identifier) => {
          if (!list || !identifier) return t('sharing.inviteLabel');
          try {
            await todo.lists.invite(list.id, identifier);
            await refresh(list);
            return null;
          } catch (e) {
            return t(dataErrorKey(e));
          }
        }}
      ></PromptDialog>
    </>
  );
  return { open, sheets };
}

/** Email in Cuenta: others can invite this account to their lists with it (C1.1). */
export function EmailSetting() {
  const { t } = useTranslation();
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; key: string } | null>(null);

  useEffect(() => {
    let alive = true;
    todo.preferences.get().then(
      (p) => alive && setEmail(p.email ?? ''),
      () => alive && setEmail(''),
    );
    return () => {
      alive = false;
    };
  }, []);

  if (email === null) return null;

  async function save() {
    setBusy(true);
    try {
      const saved = await todo.preferences.update({ email: email?.trim() || null });
      setEmail(saved.email ?? '');
      setMessage({ error: false, key: 'settings.emailSaved' });
    } catch (e) {
      setMessage({ error: true, key: dataErrorKey(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.setting}>
      <Field
        label={t('settings.email')}
        icon="mail-outline"
        placeholder={t('settings.emailPlaceholder')}
        hint={t('settings.emailHint')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        maxLength={EMAIL_MAX}
      />
      {message &&
        (message.error ? (
          <ErrorText>{t(message.key)}</ErrorText>
        ) : (
          <Body muted>{t(message.key)}</Body>
        ))}
      <Button title={t('common.save')} variant="plain" busy={busy} onPress={() => void save()} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  text: { fontFamily: font.regular, fontSize: 16 },
  small: { fontFamily: font.regular, fontSize: 13 },
  heading: { fontFamily: font.semibold, fontSize: 16 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: font.regular,
    fontSize: 16,
  },
  option: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  box: { gap: 10, padding: 14, borderRadius: radius.md, borderWidth: 1, marginBottom: 8 },
  invitation: { gap: 8 },
  setting: { gap: 6 },
});
