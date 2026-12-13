const params = new URLSearchParams(window.location.search);
const destination = params.get('flow') === 'sales' ? '/sales.html' : '/utang.html';
window.location.replace(destination + window.location.search);
