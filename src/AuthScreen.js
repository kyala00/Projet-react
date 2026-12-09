import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { GithubAuthProvider, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { auth } from '../config';

WebBrowser.maybeCompleteAuthSession();

const colors = {
  ink: '#18332f',
  muted: '#697873',
  green: '#176c59',
  pale: '#edf4ee',
  line: '#dce5dc',
  white: '#ffffff',
  red: '#a53b36',
};

function messageFor(error) {
  const messages = {
    'auth/invalid-email': 'Adresse courriel invalide.',
    'auth/invalid-credential': 'Courriel ou mot de passe incorrect.',
    'auth/email-already-in-use': 'Cette adresse est deja utilisee.',
    'auth/weak-password': 'Le mot de passe doit contenir au moins 6 caracteres.',
    'auth/network-request-failed': 'Connexion impossible. Verifiez votre reseau.',
  };
  return messages[error?.code] || error?.message || 'Une erreur est survenue.';
}

export default function AuthScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [githubCode, setGithubCode] = useState('');
  const [request, response, promptGoogle] = Google.useAuthRequest({
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    scopes: ['openid', 'profile', 'email'],
  });

  useEffect(() => {
    if (response?.type !== 'success') return;
    const idToken = response.authentication?.idToken || response.params?.id_token;
    if (!idToken) {
      setErrorText('Google n’a pas retourne de jeton. Verifiez les identifiants OAuth.');
      return;
    }
    setBusy(true);
    signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
      .catch((error) => setErrorText(messageFor(error)))
      .finally(() => setBusy(false));
  }, [response]);

  async function submitEmail() {
    setBusy(true);
    setErrorText('');
    try {
      const { createUserWithEmailAndPassword, signInWithEmailAndPassword } = await import('firebase/auth');
      if (creatingAccount) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (error) {
      setErrorText(messageFor(error));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGithub() {
    const clientId = process.env.EXPO_PUBLIC_GITHUB_CLIENT_ID;
    if (!clientId || clientId === 'remplacer') {
      setErrorText('Ajoutez le client ID GitHub dans le fichier .env.');
      return;
    }

    setBusy(true);
    setErrorText('');
    setGithubCode('');
    try {
      const start = await fetch('https://github.com/login/device/code', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, scope: 'read:user user:email' }),
      });
      const device = await start.json();
      if (!start.ok || !device.device_code) throw new Error(device.error_description || 'Demande GitHub refusee.');

      setGithubCode(device.user_code);
      await WebBrowser.openBrowserAsync(device.verification_uri);

      const expiresAt = Date.now() + device.expires_in * 1000;
      let interval = Math.max(device.interval || 5, 5) * 1000;
      while (Date.now() < expiresAt) {
        const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: clientId,
            device_code: device.device_code,
            grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          }),
        });
        const token = await tokenResponse.json();
        if (token.access_token) {
          await signInWithCredential(auth, GithubAuthProvider.credential(token.access_token));
          setGithubCode('');
          return;
        }
        if (token.error === 'slow_down') interval += 5000;
        else if (token.error !== 'authorization_pending') {
          throw new Error(token.error_description || 'Connexion GitHub interrompue.');
        }
        await new Promise((resolve) => setTimeout(resolve, interval));
      }
      throw new Error('Le code GitHub a expire. Recommencez la connexion.');
    } catch (error) {
      setErrorText(messageFor(error));
      setGithubCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>M</Text></View>
        <Text style={styles.eyebrow}>GESTION MÉDICALE</Text>
        <Text style={styles.title}>Medi<Text style={styles.titleAccent}>RendezVous</Text></Text>
          <Text style={styles.subtitle}>Connectez-vous pour gérer vos dossiers et rendez-vous.</Text>

        <View style={styles.form}>
          <Text style={styles.label}>Adresse courriel</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="nom@exemple.fr"
            placeholderTextColor="#97a49c"
            style={styles.input}
            value={email}
          />
          <Text style={styles.label}>Mot de passe</Text>
          <TextInput
            autoCapitalize="none"
            onChangeText={setPassword}
            onSubmitEditing={submitEmail}
            placeholder="6 caractères minimum"
            placeholderTextColor="#97a49c"
            secureTextEntry
            style={styles.input}
            value={password}
          />
          {errorText ? <Text accessibilityRole="alert" style={styles.error}>{errorText}</Text> : null}
          {githubCode ? <Text style={styles.code}>Code GitHub : {githubCode}</Text> : null}
          <Pressable disabled={busy || !email || password.length < 6} onPress={submitEmail} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (busy || !email || password.length < 6) && styles.disabled]}>
            {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryButtonText}>{creatingAccount ? 'Créer mon compte' : 'Se connecter'}</Text>}
          </Pressable>
          <Pressable onPress={() => { setCreatingAccount((current) => !current); setErrorText(''); }} style={styles.switchButton}>
            <Text style={styles.switchText}>{creatingAccount ? 'Déjà un compte ? Se connecter' : 'Nouveau ici ? Créer un compte'}</Text>
          </Pressable>
        </View>

        <View style={styles.divider}><View style={styles.rule} /><Text style={styles.orText}>OU CONTINUER AVEC</Text><View style={styles.rule} /></View>
        <View style={styles.providers}>
          <Pressable accessibilityRole="button" disabled={busy || !request} onPress={() => promptGoogle()} style={({ pressed }) => [styles.providerButton, pressed && styles.pressed, (!request || busy) && styles.disabled]}>
            <MaterialCommunityIcons color="#4285f4" name="google" size={19} /><Text style={styles.providerText}>Google</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={signInWithGithub} style={({ pressed }) => [styles.providerButton, pressed && styles.pressed, busy && styles.disabled]}>
            <MaterialCommunityIcons color={colors.ink} name="github" size={19} /><Text style={styles.providerText}>GitHub</Text>
          </Pressable>
        </View>
        <Text style={styles.footnote}>Vos donnees sont reservees a votre espace de travail.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f2f6f2' },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40, maxWidth: 480, width: '100%', alignSelf: 'center' },
  brandMark: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    shadowColor: colors.green,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
  },
  brandMarkText: { color: colors.white, fontSize: 24, fontWeight: '800' },
  eyebrow: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1.4, marginBottom: 8 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '800', letterSpacing: -0.7 },
  titleAccent: { color: colors.green },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 10, marginBottom: 26 },
  form: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e5ebe4',
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 3,
  },
  label: { color: colors.ink, fontSize: 13, fontWeight: '700', marginBottom: 7 },
  input: { height: 50, borderWidth: 1, borderColor: colors.line, borderRadius: 11, paddingHorizontal: 14, color: colors.ink, marginBottom: 17, backgroundColor: '#fcfdfb' },
  primaryButton: { height: 50, borderRadius: 11, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  switchButton: { alignItems: 'center', paddingTop: 17, paddingBottom: 2 },
  switchText: { color: colors.green, fontSize: 13, fontWeight: '700' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 22 },
  rule: { flex: 1, height: 1, backgroundColor: colors.line },
  orText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  providers: { flexDirection: 'row', gap: 12 },
  providerButton: { flex: 1, height: 48, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  providerGlyph: { color: colors.green, fontWeight: '800', fontSize: 14 },
  providerText: { color: colors.ink, fontWeight: '700' },
  footnote: { color: colors.muted, textAlign: 'center', fontSize: 12, marginTop: 24 },
  error: { color: colors.red, fontSize: 13, marginBottom: 12 },
  code: { color: colors.green, backgroundColor: colors.pale, padding: 10, borderRadius: 8, marginBottom: 12, fontWeight: '700' },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.55 },
});
