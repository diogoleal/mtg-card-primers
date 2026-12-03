import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addGame, chronological, gameLine, gameStats, joinOpponents, parseGame, parseGames, shortNameMatch, splitOpponents } from '../src/games.ts';

test('a game per line: date, result, opponents and note', () => {
	assert.deepEqual(parseGame('2026-11-28: win vs Atraxa, Yuriko, Krenko — Pitiless Plunderer loop'), {
		date: '2026-11-28',
		result: 'win',
		opponents: ['Atraxa', 'Yuriko', 'Krenko'],
		details: [],
		note: 'Pitiless Plunderer loop',
	});
	assert.deepEqual(parseGame('- 28/11/2026 derrota · turno 9 · contra Kinnan; Tymna the Weaver -- sem mana'), {
		date: '2026-11-28',
		result: 'loss',
		opponents: ['Kinnan', 'Tymna the Weaver'],
		details: ['turno 9'],
		note: 'sem mana',
	});
	assert.deepEqual(parseGame('loss'), { result: 'loss', opponents: [], details: [] });
});

test('results in English and Portuguese, letters and places', () => {
	for (const [text, result] of [
		['win', 'win'],
		['Won', 'win'],
		['W', 'win'],
		['vitória', 'win'],
		['V', 'win'],
		['venci', 'win'],
		['loss', 'loss'],
		['L', 'loss'],
		['derrota', 'loss'],
		['perdi', 'loss'],
		['draw', 'draw'],
		['empate', 'draw'],
		['1st', 'win'],
		['2nd', 'loss'],
		['3º', 'loss'],
	] as const) {
		assert.equal(parseGame(`2026-01-02: ${text} vs Atraxa`)?.result, result, text);
	}
	assert.deepEqual(parseGame('2nd vs Atraxa')?.details, ['2nd']);
	assert.equal(parseGame('Won the game with Craterhoof'), null);
	assert.equal(parseGame('Lots of removal in this meta'), null);
});

test('opponents: commas, semicolons, links and names with "the"', () => {
	assert.deepEqual(splitOpponents('Atraxa, Yuriko, Krenko'), ['Atraxa', 'Yuriko', 'Krenko']);
	assert.deepEqual(splitOpponents('Grist, the Hunger Tide, Edgar Markov'), ['Grist, the Hunger Tide', 'Edgar Markov']);
	assert.deepEqual(splitOpponents("Kinnan, Bonder Prodigy; Atraxa, Praetors' Voice"), ['Kinnan, Bonder Prodigy', "Atraxa, Praetors' Voice"]);
	assert.deepEqual(splitOpponents('[[Atraxa]] + [[Yuriko|Yuri]]'), ['Atraxa', 'Yuriko']);
	assert.deepEqual(parseGame('win x Atraxa, Yuriko')?.opponents, ['Atraxa', 'Yuriko']);
});

test('halves of a name are joined back when they are the same card', () => {
	assert.deepEqual(joinOpponents(['Kinnan', 'Bonder Prodigy', 'Atraxa'], ['Kinnan, Bonder Prodigy', 'Kinnan, Bonder Prodigy', null]), [
		{ name: 'Kinnan, Bonder Prodigy', card: 'Kinnan, Bonder Prodigy' },
		{ name: 'Atraxa', card: null },
	]);
	assert.deepEqual(joinOpponents(['Kinnan', 'Bonder Prodigy'], [null, 'Kinnan, Bonder Prodigy']), [
		{ name: 'Kinnan, Bonder Prodigy', card: 'Kinnan, Bonder Prodigy' },
	]);
	assert.equal(joinOpponents(['Yuriko', 'Krenko'], [null, 'Krenko, Mob Boss']).length, 2);
});

test('a short name is the commander written in full elsewhere', () => {
	const cards = ["Atraxa, Praetors' Voice", 'Krenko, Mob Boss', 'Krenko, Tin Street Kingpin', 'Esika, God of the Tree // The Prismatic Bridge'];
	assert.equal(shortNameMatch('atraxa', cards), "Atraxa, Praetors' Voice");
	assert.equal(shortNameMatch('Krenko', cards), null);
	assert.equal(shortNameMatch('Esika', cards), 'Esika, God of the Tree // The Prismatic Bridge');
	assert.equal(shortNameMatch('Yuriko', cards), null);
});

test('the block: title, games and other lines', () => {
	const g = parseGames('title: League\n// comment\nwin vs Atraxa\nPod at the store\n\nloss');
	assert.equal(g.title, 'League');
	assert.equal(g.games.length, 2);
	assert.deepEqual(g.notes, ['Pod at the store']);
});

test('record: wins, losses, rate, expected rate, streak and form', () => {
	const { games } = parseGames(
		[
			'2026-11-21: loss vs Kinnan, Tymna, Atraxa — mana screw',
			'2026-11-07: win vs Atraxa, Yuriko, Krenko — Craterhoof',
			'2026-11-28: win vs atraxa, Edgar — Pitiless Plunderer loop',
			'2026-11-29: win vs Yuriko — craterhoof',
			'2026-11-30: draw',
		].join('\n'),
	);
	const s = gameStats(games);
	assert.equal(s.games, 5);
	assert.deepEqual([s.wins, s.losses, s.draws], [3, 1, 1]);
	assert.equal(s.winRate, 0.6);
	assert.equal(s.expected!.toFixed(3), ((1 / 4 + 1 / 4 + 1 / 3 + 1 / 2) / 4).toFixed(3));
	assert.deepEqual(s.streak, { result: 'draw', count: 1 });
	assert.deepEqual(s.form, ['win', 'loss', 'win', 'win', 'draw']);
	assert.deepEqual(s.opponents[0], { name: 'Atraxa', games: 3, wins: 2 });
	assert.deepEqual(s.winReasons[0], { text: 'Craterhoof', count: 2 });
	assert.deepEqual(s.lossReasons, [{ text: 'mana screw', count: 1 }]);
	assert.deepEqual(gameStats([]).streak, undefined);
});

test('chronological order keeps undated games after the game before them', () => {
	const { games } = parseGames('2026-02-01: win\nloss\n2026-01-01: draw');
	assert.deepEqual(chronological(games).map((g) => g.result), ['draw', 'win', 'loss']);
});

test('a game written back as a line', () => {
	const line = '2026-11-28: win · turn 9 vs Kinnan, Bonder Prodigy; Atraxa — Plunderer loop';
	assert.equal(gameLine(parseGame(line)!), line);
	assert.equal(gameLine({ result: 'loss', opponents: ['Atraxa', 'Yuriko'], details: [] }), 'loss vs Atraxa, Yuriko');
});

test('a game added to the block, or to a new Games section', () => {
	const note = '# Deck\n\n```mtg-games\n2026-11-01: win\n\n```\n\nText';
	assert.equal(addGame(note, '2026-11-02: loss'), '# Deck\n\n```mtg-games\n2026-11-01: win\n2026-11-02: loss\n\n```\n\nText');
	assert.equal(addGame('```mtg-games\n```', 'win'), '```mtg-games\nwin\n```');
	assert.equal(addGame('# Deck\n\nText\n', 'win'), '# Deck\n\nText\n\n## Games\n\n```mtg-games\nwin\n```\n');
});
