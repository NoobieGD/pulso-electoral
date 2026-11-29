// España, Congreso, 23 de julio de 2023. Los avances reflejan los porcentajes
// comunicados en las ruedas de prensa de las 14:30 y las 18:30. Su base es el
// censo de electores residentes en España de las mesas que habían informado.
// Solo incluían voto presencial. El cierre provisional incorpora el voto por
// correo de residentes. El punto de las 20 h indica el cierre en hora local,
// no la hora de publicación de un tercer avance nacional.
window.REFERENCE_2023 = {
  points: [
    { hour: 14, pct: 40.48, source: 'avance14' },
    { hour: 18, pct: 53.12, source: 'avance18' },
    { hour: 20, pct: 70.40, voters: 24743612, census: 35146062, source: 'cierre' }
  ],
  sources: [
    { id: 'avance14', name: 'La Moncloa · comparecencia del primer avance del 23J', url: 'https://x.com/i/broadcasts/1gqxvyyjMalJB' },
    { id: 'avance18', name: 'La Moncloa · comparecencia del segundo avance del 23J', url: 'https://x.com/i/broadcasts/1kvKpmmMDzwGE' },
    { id: 'video', name: 'RTVE · declaración de Interior y datos de los dos avances', url: 'https://www.youtube.com/watch?v=uAt8XiqgdgU' },
    { id: 'cierre', name: 'Oficina Municipal de Dades de Barcelona · dosier provisional, tabla 3.2', url: 'https://bcnroc.ajuntament.barcelona.cat/jspui/bitstream/11703/132004/1/20230724_postelectoral_generals_2023.pdf' },
    { id: 'metodologia', name: 'Ministerio del Interior · metodología de participación', url: 'https://infoelectoral.interior.gob.es/export/sites/default/pdf/metodologia/Metodologia.pdf' }
  ],
  note: 'Los avances cuentan el voto presencial. El cierre provisional incluye el voto por correo de residentes en España. El escrutinio general incorpora posteriormente el voto exterior y las rectificaciones de las juntas.'
};
