import { Accordion, AccordionDetails, AccordionSummary, Alert, Button, Checkbox, Container, FormControlLabel, Stack, TextField, Typography } from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { useState, type FormEvent } from 'react';
import { decks } from '../model/pokerDecks';
import type { GameSettings } from '../api/pokerApi';

const CreateGame = ({ pending, error, onCreate, onCancel }: {
  pending: boolean;
  error: string;
  onCreate: (settings: GameSettings) => void;
  onCancel: () => void;
}) => {
  const [gameName, setGameName] = useState('');
  const [deck, setDeck] = useState<string>(decks[0].id);
  const [customDeck, setCustomDeck] = useState('');
  const [autoReveal, setAutoReveal] = useState(false);
  const [validation, setValidation] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = gameName.trim();
    if (!title) {
      setValidation('Enter a game name.');
      return;
    }

    const customCards = deck === 'custom' ? customDeck.split(',').map(card => card.trim()) : undefined;
    if (customCards && (customCards.length < 2 || customCards.length > 24 ||
        customCards.some(card => !card || card.length > 12) || new Set(customCards).size !== customCards.length)) {
      setValidation('Enter 2 to 24 distinct cards of up to 12 characters each.');
      return;
    }

    setValidation('');
    onCreate({ gameName: title, deck, customCards, autoReveal });
  };


  return <Container component="main" maxWidth="sm" sx={{ py: 3 }}>
    <Typography component="h1" variant="h4" gutterBottom>Create a game</Typography>
    <Stack component="form" spacing={2} onSubmit={submit} onChange={() => setValidation('')}>
      <TextField label="Game name" id="game-name" value={gameName} autoFocus
        slotProps={{ htmlInput: { maxLength: 80, required: true } }} onChange={event => setGameName(event.target.value)} />
      <TextField select label="Deck" id="game-deck" value={deck} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
        onChange={event => setDeck(event.target.value)}>
        {decks.map(option => <option key={option.id} value={option.id}>{option.name} ({option.cards.join(', ')})</option>)}
        <option value="custom">Create custom deck…</option>
      </TextField>
      {deck === 'custom' && <TextField label="Custom cards" id="custom-deck" value={customDeck}
        slotProps={{ htmlInput: { required: true, maxLength: 400 } }} onChange={event => setCustomDeck(event.target.value)}
        helperText="Separate cards with commas. For example, 0, 0.5, 1, 2, ?" />}
      <Accordion disableGutters variant="outlined">
        <AccordionSummary expandIcon={<ExpandMore />}>Advanced settings</AccordionSummary>
        <AccordionDetails><FormControlLabel control={<Checkbox checked={autoReveal} onChange={event => setAutoReveal(event.target.checked)} />}
          label="Reveal cards automatically when everyone votes" /></AccordionDetails>
      </Accordion>
      {(validation || error) && <Alert severity="error">{validation || error}</Alert>}
      <Button type="submit" variant="contained" disabled={pending}>Create game</Button>
      <Button disabled={pending} onClick={onCancel}>Back to rooms</Button>
    </Stack>
  </Container>;
};

export default CreateGame;
