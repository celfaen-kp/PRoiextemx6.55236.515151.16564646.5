/* La agenda «hoy primero»: el mes entero con la semana en curso marcada y puntos
 * en los días con citas (V38.7), la próxima cita en grande, las tareas, tocar un
 * día filtra la lista, y se ven las de todos. */
var app = nodo();
document.querySelector = function (q) { return q === '#app' ? app : nodo(); };
S.users = [{ id: 'u1', nombre: 'Xavi', rol: 'presupuestos', activo: true, empId: 'e1' }, { id: 'u2', nombre: 'Ramon', rol: 'presupuestos', activo: true, empId: 'e2' }];
empRows = [{ id: 'e1', nombre: 'Xavi' }, { id: 'e2', nombre: 'Ramon' }];
empIdPorNombre = { Xavi: 'e1', Ramon: 'e2' };
function dia(n, h) { var d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); }
V.agenda.cargado = true; V.agenda.clientes = []; V.tareas.cargado = true; V.tareas.filas = [];
V.agenda.citas = [
  { id: 'c1', estado: 'pendiente', inicio: dia(1, 10), duracion_min: 60, empleado_id: 'e1', cliente: { nombre: 'Ana' } },
  { id: 'c2', estado: 'pendiente', inicio: dia(1, 12), duracion_min: 60, empleado_id: 'e2', cliente: { nombre: 'José Gil' } },
  { id: 'c3', estado: 'pendiente', inicio: dia(3, 9), duracion_min: 60, empleado_id: 'e2', cliente: { nombre: 'David Portol' } },
];
function pinta() { V.user = { id: 'u1' }; V.view = 'agenda'; render(); return app.innerHTML; }

titulo('Hoy primero');
var h = pinta();
comprueba('el mes entero a la vista, sin la tira de la semana (V38.7)', h.indexOf('class="ag-mes"') > -1 && h.indexOf('ag-semana') === -1 && h.indexOf('ag_mesToggle') === -1);
igual('una sola semana remarcada: la de hoy', (h.match(/class="ag-mes-s act"/g) || []).length, 1);
comprueba('y hoy está dentro de ella', new RegExp('class="ag-mes-s act">(?:(?!ag-mes-s).)*data-dia="' + hoyISO() + '"').test(h));
igual('hoy va marcado una vez', (h.match(/class="ag-mes-d[^"]* hoy[^"]*" data-a="ag_dia" data-dia="/g) || []).length, 1);
comprueba('las semanas van de lunes a domingo, enteras', (h.match(/class="ag-mes-d/g) || []).length % 7 === 0 && h.indexOf('<i>L</i><i>M</i><i>X</i><i>J</i><i>V</i><i>S</i><i>D</i>') > -1);
comprueba('el filtro «Todo / Lo mío» va con el mes', h.indexOf('data-a="ag_filtro" data-f="mias"') > -1);
comprueba('saluda por el nombre', h.indexOf('Hola, Xavi') > -1);
comprueba('la próxima cita en grande, con Empezar visita', h.indexOf('ag-prox') > -1 && h.indexOf('Próxima cita') > -1);
comprueba('la próxima es la de Ana (mañana 10:00) y no se repite abajo', h.split('>Ana<').length - 1 === 1);
comprueba('las de todos (también las de Ramon)', h.indexOf('José Gil') > -1 && h.indexOf('David Portol') > -1);
var manana0 = fechaLocal(dia(1, 10));
comprueba('mañana con dos puntos en el mes', manana0.slice(0, 7) !== hoyISO().slice(0, 7) && h.indexOf('data-dia="' + manana0 + '"') < 0 ? true : new RegExp('data-dia="' + manana0 + '"><b>\\d+</b><em><u></u><u></u></em>').test(h));
comprueba('sin el botón «+ Cliente» en la cabecera', h.indexOf('ag_nuevoCliente') === -1);
var manana = fechaLocal(dia(1, 10));
A.ag('ag_dia', { dia: manana });
h = pinta();
comprueba('al tocar mañana, solo las de mañana', h.indexOf('José Gil') > -1 && h.indexOf('David Portol') === -1);
comprueba('botón «Ver todo»', h.indexOf('Ver todo') > -1);
comprueba('el día elegido queda marcado en el mes', new RegExp('class="ag-mes-d[^"]* sel" data-a="ag_dia" data-dia="' + manana + '"').test(h) || manana.slice(0, 7) !== hoyISO().slice(0, 7));
comprueba('con un día elegido, la próxima cita grande se aparta', h.indexOf('ag-prox') === -1);
A.ag('ag_dia', { dia: manana });
h = pinta();
comprueba('al volver a tocar, todas otra vez', h.indexOf('David Portol') > -1);
A.ag('ag_mes', { m: '1' });
comprueba('pasa al mes siguiente', V.agenda.mes > hoyISO().slice(0, 7));
h = pinta();
comprueba('en otro mes se puede volver atrás', h.indexOf('data-a="ag_mes" data-m="-1"') > -1);
A.ag('ag_mes', { m: '0' });
h = pinta();
comprueba('tocar el nombre del mes vuelve al de hoy, y de ahí no se retrocede', V.agenda.mes === null && h.indexOf('data-a="ag_mes" data-m="-1"') === -1);
V.agenda.mes = '2020-01';
comprueba('un mes ya pasado no se pinta: sale el de hoy', pinta().indexOf('data-dia="' + hoyISO() + '"') > -1);
V.agenda.mes = null;
resultado();
