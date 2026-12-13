import { requireSupabase } from './supabase';

export type Conversation = { id: string; user_id: string; category: string; title: string; created_at: string; updated_at: string };
export type ChatMessage = { id: string; conversation_id: string; role: 'user' | 'assistant'; content: string; created_at: string };
export type LibraryItem = { id: string; user_id: string; title: string; category: string; content: string; source_message_id: string | null; uploaded_file_id: string | null; created_at: string; updated_at: string };

export async function listConversations() {
  const { data, error } = await requireSupabase().from('conversations').select('*').order('updated_at', { ascending: false });
  if (error) throw error;
  return data as Conversation[];
}
export async function listMessages(conversationId: string) {
  const { data, error } = await requireSupabase().from('messages').select('*').eq('conversation_id', conversationId).order('created_at');
  if (error) throw error;
  return data as ChatMessage[];
}
export async function createConversation(category: string, title = `New ${category} Chat`) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to create a conversation.');
  const { data, error } = await client.from('conversations').insert({ user_id: user.id, category, title }).select('*').single();
  if (error) throw error;
  return data as Conversation;
}
export async function addMessage(conversation: Conversation, content: string) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to send a message.');
  const { data: message, error } = await client.from('messages').insert({ user_id: user.id, conversation_id: conversation.id, role: 'user', content }).select('*').single();
  if (error) throw error;
  const title = conversation.title.startsWith('New ') ? content.slice(0, 80) : conversation.title;
  const { error: updateError } = await client.from('conversations').update({ title, updated_at: new Date().toISOString() }).eq('id', conversation.id);
  if (updateError) throw updateError;
  return message as ChatMessage;
}
export async function listLibraryItems() {
  const { data, error } = await requireSupabase().from('library_items').select('*').order('updated_at', { ascending: false });
  if (error) throw error;
  return data as LibraryItem[];
}
export async function createLibraryItem(input: Pick<LibraryItem, 'title' | 'category' | 'content'> & Partial<Pick<LibraryItem, 'source_message_id'>>) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to save library items.');
  const { data, error } = await client.from('library_items').insert({ ...input, user_id: user.id }).select('*').single();
  if (error) throw error;
  return data as LibraryItem;
}
export async function deleteLibraryItem(id: string) {
  const { error } = await requireSupabase().from('library_items').delete().eq('id', id);
  if (error) throw error;
}

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
export async function uploadAvatar(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('Choose a JPEG, PNG, WebP, or GIF image.');
  if (file.size > MAX_AVATAR_BYTES) throw new Error('Avatar images must be 5 MB or smaller.');
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to upload an avatar.');
  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'img';
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const { error: uploadError } = await client.storage.from('avatars').upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;
  const { error: profileError } = await client.from('profiles').update({ avatar_path: path }).eq('id', user.id);
  if (profileError) { await client.storage.from('avatars').remove([path]); throw profileError; }
  return path;
}
export async function getAvatarUrl(path: string | null) {
  if (!path) return '';
  const { data, error } = await requireSupabase().storage.from('avatars').createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}

export async function clearAvatar(path: string | null) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to update your avatar.');
  if (path) {
    const { error } = await client.storage.from('avatars').remove([path]);
    if (error) throw error;
  }
  const { error } = await client.from('profiles').update({ avatar_path: null }).eq('id', user.id);
  if (error) throw error;
}

export async function uploadDocument(file: File) {
  const allowed = new Set(['application/pdf', 'text/plain', 'text/csv', 'application/json']);
  if (!allowed.has(file.type)) throw new Error('Choose a PDF, TXT, CSV, or JSON file.');
  if (file.size > 50 * 1024 * 1024) throw new Error('Documents must be 50 MB or smaller.');
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to upload documents.');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-180) || 'document';
  const path = `${user.id}/${crypto.randomUUID()}-${safeName}`;
  const { error: uploadError } = await client.storage.from('documents').upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;
  const { data, error } = await client.from('uploaded_files').insert({ user_id: user.id, bucket: 'documents', object_path: path, file_name: file.name.slice(0, 255), mime_type: file.type, size_bytes: file.size }).select('*').single();
  if (error) { await client.storage.from('documents').remove([path]); throw error; }
  return data;
}

export async function getDocumentUrl(path: string) {
  const { data, error } = await requireSupabase().storage.from('documents').createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteDocument(id: string, path: string) {
  const client = requireSupabase();
  const { error: objectError } = await client.storage.from('documents').remove([path]);
  if (objectError) throw objectError;
  const { error } = await client.from('uploaded_files').delete().eq('id', id);
  if (error) throw error;
}

export type SavedGeneratedImage = LibraryItem & { image_url: string; prompt: string };

export async function saveGeneratedImage(blob: Blob, prompt: string) {
  if (blob.type !== 'image/png') throw new Error('Only generated PNG images can be saved.');
  if (blob.size > 10 * 1024 * 1024) throw new Error('Generated images must be 10 MB or smaller.');
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to save generated images to your Library.');

  const id = crypto.randomUUID();
  const path = `${user.id}/${id}.png`;
  const { error: uploadError } = await client.storage.from('generated-images').upload(path, blob, {
    contentType: 'image/png',
    upsert: false,
  });
  if (uploadError) throw uploadError;

  let uploadedFileId: string | null = null;
  try {
    const { data: file, error: fileError } = await client.from('uploaded_files').insert({
      user_id: user.id,
      bucket: 'generated-images',
      object_path: path,
      file_name: `luminaries-${id}.png`,
      mime_type: 'image/png',
      size_bytes: blob.size,
    }).select('*').single();
    if (fileError) throw fileError;
    uploadedFileId = file.id;

    const { data: item, error: itemError } = await client.from('library_items').insert({
      user_id: user.id,
      title: `Generated image ${new Date().toLocaleString()}`,
      category: 'Generated Images',
      content: prompt,
      uploaded_file_id: uploadedFileId,
    }).select('*').single();
    if (itemError) throw itemError;

    const { data: signed, error: signedError } = await client.storage.from('generated-images').createSignedUrl(path, 3600);
    if (signedError) throw signedError;
    return { ...(item as LibraryItem), image_url: signed.signedUrl, prompt };
  } catch (error) {
    if (uploadedFileId) await client.from('uploaded_files').delete().eq('id', uploadedFileId);
    await client.storage.from('generated-images').remove([path]);
    throw error;
  }
}

export async function listSavedGeneratedImages() {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to view your generated images.');
  const { data: items, error: itemsError } = await client.from('library_items')
    .select('*').eq('user_id', user.id).eq('category', 'Generated Images')
    .order('created_at', { ascending: false });
  if (itemsError) throw itemsError;
  if (!items?.length) return [] as SavedGeneratedImage[];

  const fileIds = items.map((item) => item.uploaded_file_id).filter((id): id is string => Boolean(id));
  const { data: files, error: filesError } = await client.from('uploaded_files')
    .select('id, object_path, bucket').eq('user_id', user.id).in('id', fileIds);
  if (filesError) throw filesError;
  const byId = new Map((files || []).map((file) => [file.id, file]));
  return Promise.all(items.map(async (item) => {
    const file = item.uploaded_file_id ? byId.get(item.uploaded_file_id) : null;
    if (!file || file.bucket !== 'generated-images') return null;
    const { data: signed, error } = await client.storage.from('generated-images').createSignedUrl(file.object_path, 3600);
    if (error) throw error;
    return { ...(item as LibraryItem), image_url: signed.signedUrl, prompt: item.content || '' };
  })).then((rows) => rows.filter((item): item is SavedGeneratedImage => item !== null));
}

export async function deleteSavedGeneratedImage(item: SavedGeneratedImage) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in to delete saved images.');
  const { data: file, error: lookupError } = await client.from('uploaded_files')
    .select('id, object_path, bucket').eq('id', item.uploaded_file_id).eq('user_id', user.id).maybeSingle();
  if (lookupError) throw lookupError;
  if (file?.bucket === 'generated-images') {
    const { error: removeError } = await client.storage.from('generated-images').remove([file.object_path]);
    if (removeError) throw removeError;
    const { error: fileDeleteError } = await client.from('uploaded_files').delete().eq('id', file.id).eq('user_id', user.id);
    if (fileDeleteError) throw fileDeleteError;
  }
  await deleteLibraryItem(item.id);
}
