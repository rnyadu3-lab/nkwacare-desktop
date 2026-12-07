document.getElementById('c').addEventListener('click', () => window.close());
document.getElementById('f').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const r = await window.nkPrompt.setAddress(document.getElementById('a').value);
  if (r.ok) window.close(); else document.getElementById('e').textContent = r.error;
});
