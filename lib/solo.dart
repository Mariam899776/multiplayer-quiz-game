import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import 'api.dart';
import 'questions.dart';
import 'store.dart';
import 'sync.dart';

/// Time allowed per question, the same as the online game.
const int soloQuestionMs = 15000;

/// Points for a correct answer: 100 base plus up to 50 for speed.
int soloPoints(int msLeft) {
  final left = msLeft.clamp(0, soloQuestionMs);
  return 100 + ((50 * left) / soloQuestionMs).round();
}

List<SoloQuestion> pickQuestions({
  required int count,
  String category = 'all',
  Random? rnd,
}) {
  final r = rnd ?? Random();
  final pool = category == 'all'
      ? List<SoloQuestion>.from(soloQuestions)
      : soloQuestions.where((q) => q.category == category).toList();
  pool.shuffle(r);
  if (pool.isEmpty) return [];
  return pool.take(count.clamp(1, pool.length)).toList();
}

/// A solo round: the questions, the score and where we are. No I/O, so the
/// game rules can be tested on their own.
class SoloSession {
  final List<SoloQuestion> questions;
  int index = 0;
  int score = 0;
  int correct = 0;
  int? picked; // chosen answer for the current question, -1 when time ran out
  int lastPoints = 0;
  bool finished = false;

  SoloSession(this.questions);

  SoloQuestion get current => questions[index];
  bool get done => finished || index >= questions.length;
  bool get answered => picked != null;

  void answer(int choice, int msLeft) {
    if (answered || done) return;
    picked = choice;
    if (choice == current.answer) {
      lastPoints = soloPoints(msLeft);
      score += lastPoints;
      correct += 1;
    } else {
      lastPoints = 0;
    }
  }

  void timeout() {
    if (answered || done) return;
    picked = -1;
    lastPoints = 0;
  }

  void next() {
    if (done) return;
    index += 1;
    picked = null;
    lastPoints = 0;
    if (index >= questions.length) finished = true;
  }
}

/// Choose how many questions and which kind, then play.
class SoloSetupScreen extends StatefulWidget {
  final Api api;
  final ResultStore store;
  final String initialName;
  const SoloSetupScreen({
    super.key,
    required this.api,
    required this.store,
    this.initialName = '',
  });

  @override
  State<SoloSetupScreen> createState() => _SoloSetupScreenState();
}

class _SoloSetupScreenState extends State<SoloSetupScreen> {
  late final TextEditingController name = TextEditingController(text: widget.initialName);
  int rounds = 10;
  String category = 'all';
  SoloResult? best;

  @override
  void initState() {
    super.initState();
    widget.store.best().then((b) {
      if (mounted) setState(() => best = b);
    });
  }

  @override
  void dispose() {
    name.dispose();
    super.dispose();
  }

  void _start() {
    final player = name.text.trim().isEmpty ? 'You' : name.text.trim();
    widget.store.saveName(player);
    Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => SoloPlayScreen(
        api: widget.api,
        store: widget.store,
        name: player,
        rounds: rounds,
        category: category,
      ),
    ));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Play solo'), centerTitle: true),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                Row(children: [
                  Icon(Icons.wifi_off_rounded, color: scheme.primary),
                  const SizedBox(width: 8),
                  const Expanded(child: Text('Works with no internet. Questions are built into the app.')),
                ]),
                const SizedBox(height: 20),
                TextField(
                  key: const Key('soloNameField'),
                  controller: name,
                  maxLength: 16,
                  decoration: const InputDecoration(labelText: 'Your name', border: OutlineInputBorder()),
                ),
                const SizedBox(height: 8),
                Text('Questions: $rounds', style: Theme.of(context).textTheme.titleMedium),
                Slider(
                  key: const Key('soloRounds'),
                  value: rounds.toDouble(),
                  min: 5,
                  max: 15,
                  divisions: 10,
                  label: '$rounds',
                  onChanged: (x) => setState(() => rounds = x.round()),
                ),
                const SizedBox(height: 8),
                Text('Category', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                Wrap(spacing: 8, children: [
                  for (final c in const [('all', 'All'), ('general', 'General'), ('flags', 'Flags')])
                    ChoiceChip(
                      key: Key('soloCat_${c.$1}'),
                      label: Text(c.$2),
                      selected: category == c.$1,
                      onSelected: (_) => setState(() => category = c.$1),
                    ),
                ]),
                const SizedBox(height: 24),
                FilledButton.icon(
                  key: const Key('soloStartButton'),
                  onPressed: _start,
                  icon: const Icon(Icons.play_arrow_rounded),
                  label: const Text('Start'),
                ),
                if (best != null) ...[
                  const SizedBox(height: 16),
                  Text('Best on this device: ${best!.score} (${best!.correct}/${best!.total})',
                      textAlign: TextAlign.center),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class SoloPlayScreen extends StatefulWidget {
  final Api api;
  final ResultStore store;
  final String name;
  final int rounds;
  final String category;
  const SoloPlayScreen({
    super.key,
    required this.api,
    required this.store,
    required this.name,
    required this.rounds,
    required this.category,
  });

  @override
  State<SoloPlayScreen> createState() => _SoloPlayScreenState();
}

class _SoloPlayScreenState extends State<SoloPlayScreen> {
  late SoloSession session = SoloSession(
      pickQuestions(count: widget.rounds, category: widget.category));
  Timer? ticker;
  int msLeft = soloQuestionMs;
  DateTime questionStart = DateTime.now();
  SoloResult? saved;
  int? bestBefore;
  String syncNote = '';

  @override
  void initState() {
    super.initState();
    _startQuestion();
    widget.store.best().then((b) {
      if (mounted) setState(() => bestBefore = b?.score);
    });
  }

  @override
  void dispose() {
    ticker?.cancel();
    super.dispose();
  }

  void _startQuestion() {
    ticker?.cancel();
    questionStart = DateTime.now();
    msLeft = soloQuestionMs;
    ticker = Timer.periodic(const Duration(milliseconds: 100), (t) {
      if (!mounted) {
        t.cancel();
        return;
      }
      final left = soloQuestionMs - DateTime.now().difference(questionStart).inMilliseconds;
      if (left <= 0) {
        t.cancel();
        setState(() {
          msLeft = 0;
          session.timeout();
        });
      } else if ((left / 100).floor() != (msLeft / 100).floor()) {
        setState(() => msLeft = left);
      }
    });
  }

  void _pick(int i) {
    if (session.answered || session.done) return;
    ticker?.cancel();
    setState(() => session.answer(i, msLeft));
  }

  void _next() {
    if (session.index + 1 >= session.questions.length) {
      _finish();
      return;
    }
    setState(() {
      session.next();
      _startQuestion();
    });
  }

  Future<void> _finish() async {
    ticker?.cancel();
    final result = SoloResult.fresh(
      name: widget.name,
      score: session.score,
      correct: session.correct,
      total: session.questions.length,
    );
    setState(() {
      session.finished = true;
      saved = result;
      syncNote = 'Saved on this device.';
    });
    await widget.store.add(result);
    final sent = await syncPendingResults(widget.api, widget.store);
    if (!mounted) return;
    setState(() {
      syncNote = sent > 0
          ? 'Saved on this device and synced to your profile.'
          : 'Saved on this device. It will sync when you are back online.';
    });
  }

  void _again() {
    setState(() {
      session = SoloSession(pickQuestions(count: widget.rounds, category: widget.category));
      saved = null;
      syncNote = '';
      _startQuestion();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(session.done ? 'Solo result' : 'Solo · ${widget.name}', textDirection: TextDirection.ltr),
        centerTitle: true,
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: session.done ? _results(context) : _question(context),
          ),
        ),
      ),
    );
  }

  Widget _question(BuildContext context) {
    final q = session.current;
    final reveal = session.answered;
    final scheme = Theme.of(context).colorScheme;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('Question ${session.index + 1} of ${session.questions.length} · Score ${session.score}',
            textAlign: TextAlign.center),
        const SizedBox(height: 8),
        LinearProgressIndicator(
          value: msLeft / soloQuestionMs,
          minHeight: 8,
          borderRadius: BorderRadius.circular(8),
        ),
        const SizedBox(height: 20),
        Text(q.text,
            key: const Key('soloQuestionText'),
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
        const SizedBox(height: 20),
        for (var i = 0; i < q.choices.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: SizedBox(
              height: 56,
              child: OutlinedButton(
                key: Key('soloChoice$i'),
                style: OutlinedButton.styleFrom(backgroundColor: _choiceColor(i, q.answer, scheme)),
                onPressed: reveal ? null : () => _pick(i),
                child: Row(children: [
                  Expanded(child: Text(q.choices[i], style: const TextStyle(fontSize: 17))),
                  if (reveal && i == q.answer) const Icon(Icons.check_circle, color: Colors.green),
                  if (reveal && i == session.picked && i != q.answer)
                    const Icon(Icons.cancel, color: Colors.red),
                ]),
              ),
            ),
          ),
        const SizedBox(height: 8),
        if (!reveal)
          Text(msLeft <= 0 ? 'Time up' : 'Pick an answer. Speed earns more points',
              textAlign: TextAlign.center)
        else ...[
          Text(
            session.picked == -1
                ? 'Time up. The answer is ${q.choices[q.answer]}.'
                : session.lastPoints > 0
                    ? 'Correct! +${session.lastPoints} points'
                    : 'Not this time. The answer is ${q.choices[q.answer]}.',
            key: const Key('soloFeedback'),
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 12),
          FilledButton(
            key: const Key('soloNextButton'),
            onPressed: _next,
            child: Text(session.index + 1 >= session.questions.length ? 'See result' : 'Next question'),
          ),
        ],
      ],
    );
  }

  Color? _choiceColor(int i, int answer, ColorScheme scheme) {
    if (!session.answered) return null;
    if (i == answer) return Colors.green.shade900;
    if (i == session.picked) return const Color(0xFF5A0A10);
    return null;
  }

  Widget _results(BuildContext context) {
    final total = session.questions.length;
    final best = [if (bestBefore != null) bestBefore!, session.score].reduce(max);
    final isBest = bestBefore == null || session.score > bestBefore!;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(isBest ? '🎉 New best score!' : 'Round finished',
            key: const Key('soloResultTitle'),
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.headlineMedium),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(children: [
              Text('${session.score}', style: const TextStyle(fontSize: 56, fontWeight: FontWeight.bold)),
              Text('points · ${session.correct} of $total correct'),
              const SizedBox(height: 8),
              Text('Best on this device: $best'),
            ]),
          ),
        ),
        const SizedBox(height: 12),
        Text(syncNote, key: const Key('soloSyncNote'), textAlign: TextAlign.center),
        const SizedBox(height: 20),
        FilledButton.icon(
          key: const Key('soloAgainButton'),
          onPressed: _again,
          icon: const Icon(Icons.refresh),
          label: const Text('Play again'),
        ),
        const SizedBox(height: 8),
        OutlinedButton(
          key: const Key('soloHomeButton'),
          onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst),
          child: const Text('Home'),
        ),
      ],
    );
  }
}
