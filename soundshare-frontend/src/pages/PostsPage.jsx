import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { api, apiUpload, FILES_URL } from "../api/client";
import { notify } from "../app/store";
import ConfirmModal from "../components/ConfirmModal";

export default function PostsPage() {
  // Список постов
  const [posts, setPosts] = useState([]);
  // Доступные треки для прикрепления к посту
  const [tracks, setTracks] = useState([]);
  // Форма создания нового поста
  const [form, setForm] = useState({ content: "", imageUrl: "", trackId: "" });
  const [imageFile, setImageFile] = useState(null);
  // Пост который сейчас редактируется
  const [editingPost, setEditingPost] = useState(null);
  // Комментарий который сейчас редактируется
  const [editingComment, setEditingComment] = useState(null);
  // Id поста/комментария для удаления (открывает confirm modal)
  const [deletePostId, setDeletePostId] = useState(null);
  const [deleteCommentId, setDeleteCommentId] = useState(null);

  const dispatch = useDispatch();
  // Берём id текущего пользователя из Redux чтобы показывать кнопки только на своих постах
  const auth = useSelector((s) => s.auth);

  async function load() {
    try {
      const [postsData, tracksData] = await Promise.all([
        api("/posts?limit=30"),
        api("/tracks?limit=100"),
      ]);
      setPosts(postsData.items || postsData);
      setTracks(tracksData.items);
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  // Создать новый пост
  async function create(e) {
    e.preventDefault();
    try {
      if (imageFile) {
        const fd = new FormData();
        fd.append("content", form.content);
        if (form.trackId) fd.append("trackId", form.trackId);
        fd.append("image", imageFile);
        await apiUpload("/posts/upload", fd);
      } else {
        await api("/posts", {
          method: "POST",
          body: JSON.stringify({ ...form, trackId: form.trackId || null }),
        });
      }
      setForm({ content: "", imageUrl: "", trackId: "" });
      setImageFile(null);
      dispatch(notify({ text: "Post published ✓", type: "ok" }));
      load();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  // Сохранить изменения поста
  async function savePost(e) {
    e.preventDefault();
    try {
      await api(`/posts/${editingPost.id}`, {
        method: "PUT",
        body: JSON.stringify({
          content: editingPost.content,
          imageUrl: editingPost.imageUrl,
          trackId: editingPost.track?.id || null,
        }),
      });
      setEditingPost(null);
      dispatch(notify({ text: "Post updated ✓", type: "ok" }));
      load();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  // Удалить пост
  async function deletePost() {
    try {
      await api(`/posts/${deletePostId}`, { method: "DELETE" });
      setDeletePostId(null);
      dispatch(notify({ text: "Post deleted", type: "ok" }));
      load();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  // Добавить комментарий
  async function addComment(e, postId) {
    e.preventDefault();
    const input = e.currentTarget;
    const content = new FormData(input).get("content");
    try {
      await api(`/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({ content }),
      });
      input.reset();
      dispatch(notify({ text: "Comment added ✓", type: "ok" }));
      load();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  // Сохранить изменения комментария
  async function saveComment(e) {
    e.preventDefault();
    try {
      await api(`/posts/comments/${editingComment.id}`, {
        method: "PUT",
        body: JSON.stringify({ content: editingComment.content }),
      });
      setEditingComment(null);
      dispatch(notify({ text: "Comment updated ✓", type: "ok" }));
      load();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  // Удалить комментарий
  async function deleteComment() {
    try {
      await api(`/posts/comments/${deleteCommentId}`, { method: "DELETE" });
      setDeleteCommentId(null);
      dispatch(notify({ text: "Comment deleted", type: "ok" }));
      load();
    } catch (error) {
      dispatch(notify({ text: error.message, type: "error" }));
    }
  }

  // Строим URL для файлов с сервера
  function fileSrc(url) {
    if (!url) return null;
    return url.startsWith("/files/") ? `${FILES_URL}${url}` : url;
  }

  // Форматируем дату
  function timeAgo(dateStr) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <section className="pageHero">
        <h1>Feed</h1>
        <p>Share what you're listening to and see what your friends are into.</p>
      </section>

      {/* Форма создания поста */}
      <div className="postComposer">
        <form onSubmit={create}>
          <textarea
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
            placeholder="What are you listening to?"
            required
            rows={3}
          />
          <div className="composerRow">
            <label className="adminFileLabel" style={{ flex: 1 }}>
              Upload image
              <input type="file" accept="image/*" onChange={(e) => setImageFile(e.target.files[0] || null)} />
            </label>
            <select
              value={form.trackId}
              onChange={(e) => setForm({ ...form, trackId: e.target.value })}
              style={{ flex: 1 }}
            >
              <option value="">🎵 Attach a song</option>
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>{t.title} — {t.artist}</option>
              ))}
            </select>
            <button type="submit">Post</button>
          </div>
        </form>
      </div>

      {/* Лента постов */}
      <div className="feedList">
        {posts.length === 0 && (
          <p className="muted" style={{ textAlign: "center", padding: "48px 0" }}>
            No posts yet. Be the first to share something!
          </p>
        )}

        {posts.map((post) => (
          <article className="feedCard" key={post.id}>
            {/* Шапка поста: аватар + имя + время */}
            <div className="feedHeader">
              <img
                src={fileSrc(post.avatarUrl) || "https://placehold.co/40x40/dbe4f0/667085?text=U"}
                alt=""
                className="feedAvatar"
              />
              <div className="feedHeaderInfo">
                <span className="feedUsername">{post.username}</span>
                {post.createdAt && (
                  <span className="feedTime">{timeAgo(post.createdAt)}</span>
                )}
              </div>

              {/* Кнопки Edit/Delete — маленькие иконки, только если это мой пост */}
              {(String(post.userId) === String(auth.userId) || auth.role === "ADMIN") && (
              <div className="feedPostActions">
                <button
                  className="iconBtn"
                  title="Edit post"
                  onClick={() => setEditingPost(post)}
                >
                  ✏️
                </button>
                <button
                  className="iconBtn iconBtnDanger"
                  title="Delete post"
                  onClick={() => setDeletePostId(post.id)}
                >
                  🗑
                </button>
              </div>
              )}
            </div>

            {/* Тело поста: текст или форма редактирования */}
            {editingPost?.id === post.id ? (
              <form className="editForm" onSubmit={savePost}>
                <textarea
                  value={editingPost.content}
                  onChange={(e) => setEditingPost({ ...editingPost, content: e.target.value })}
                  required
                  rows={3}
                />
                <input
                  value={editingPost.imageUrl || ""}
                  onChange={(e) => setEditingPost({ ...editingPost, imageUrl: e.target.value })}
                  placeholder="Image URL"
                />
                <div style={{ display: "flex", gap: "8px" }}>
                  <button style={{ padding: "7px 16px", fontSize: "13px" }}>Save</button>
                  <button
                    type="button"
                    className="ghost"
                    style={{ padding: "7px 16px", fontSize: "13px" }}
                    onClick={() => setEditingPost(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="feedBody">
                <p className="feedContent">{post.content}</p>

                {/* Картинка если есть */}
                {post.imageUrl && (
                  <img
                    src={fileSrc(post.imageUrl) || post.imageUrl}
                    alt=""
                    className="feedImage"
                  />
                )}

                {/* Прикреплённый трек */}
                {post.track && (
                  <div className="feedTrack">
                    <img
                      src={fileSrc(post.track.coverUrl) || "https://placehold.co/56x56/dbe4f0/667085?text=♪"}
                      alt=""
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: "0 0 2px", fontWeight: 600, fontSize: "14px" }}>
                        {post.track.title}
                      </p>
                      <p className="muted" style={{ margin: "0 0 6px", fontSize: "12px" }}>
                        {post.track.artist}
                      </p>
                      {post.track.audioUrl && (
                        <audio
                          controls
                          src={fileSrc(post.track.audioUrl) || post.track.audioUrl}
                          style={{ width: "100%", height: "32px" }}
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Комментарии */}
            <div className="feedComments">
              {post.comments.map((item) => (
                <div key={item.id} className="feedComment">
                  {editingComment?.id === item.id ? (
                    <form className="editForm" onSubmit={saveComment} style={{ flex: 1 }}>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <input
                          value={editingComment.content}
                          onChange={(e) => setEditingComment({ ...editingComment, content: e.target.value })}
                          required
                          style={{ flex: 1, fontSize: "13px" }}
                        />
                        <button style={{ padding: "6px 12px", fontSize: "12px" }}>Save</button>
                        <button
                          type="button"
                          className="ghost"
                          style={{ padding: "6px 10px", fontSize: "12px" }}
                          onClick={() => setEditingComment(null)}
                        >
                          ✕
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <span className="feedCommentAuthor">{item.username}</span>
                      <span className="feedCommentText">{item.content}</span>
                      {/* Кнопки комментария — иконки, только свои */}
                      {(String(item.userId) === String(auth.userId) || auth.role === "ADMIN") && (
                      <div className="feedCommentActions">
                        <button
                          className="iconBtnSm"
                          title="Edit"
                          onClick={() => setEditingComment(item)}
                        >
                          ✏️
                        </button>
                        <button
                          className="iconBtnSm iconBtnDanger"
                          title="Delete"
                          onClick={() => setDeleteCommentId(item.id)}
                        >
                          🗑
                        </button>
                      </div>
                      )}
                    </>
                  )}
                </div>
              ))}

              {/* Форма добавления комментария */}
              <form className="commentForm" onSubmit={(e) => addComment(e, post.id)}>
                <input
                  name="content"
                  placeholder="Write a comment..."
                  required
                />
                <button type="submit">Send</button>
              </form>
            </div>
          </article>
        ))}
      </div>

      {/* Модальные окна подтверждения удаления */}
      {deletePostId && (
        <ConfirmModal
          title="Delete this post?"
          onCancel={() => setDeletePostId(null)}
          onConfirm={deletePost}
        />
      )}
      {deleteCommentId && (
        <ConfirmModal
          title="Delete this comment?"
          onCancel={() => setDeleteCommentId(null)}
          onConfirm={deleteComment}
        />
      )}
    </>
  );
}
