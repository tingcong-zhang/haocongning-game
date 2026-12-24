let admin = false,
  reviewUI;
const adminButton = document.createElement('button');
adminButton.id = 'admin-entry';
$('#outline-actions').prepend(adminButton);
function adminBar() {
  document.body.classList.toggle('admin', admin);
  $('#outline-actions').hidden = mode === 'arena' || (!admin && mode === 'read');
  adminButton.textContent = admin ? '退出创世神模式' : '进入创世神模式';
  $('#save-note').hidden = $('#export-outline').hidden = !admin;
}
document.querySelectorAll('[data-dismiss]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
adminButton.onclick = () => {
  if (admin) {
    admin = false;
    showMode(mode);
    return;
  }
  $('#access-dialog').showModal();
};
$('#admin-form').onsubmit = (event) => {
  event.preventDefault();
  $('#access-dialog').close();
  admin = true;
  showMode(mode);
};
