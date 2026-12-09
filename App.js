import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { signOut } from 'firebase/auth';
import { AuthProvider, useAuth } from './src/AuthContext';
import AuthScreen from './src/AuthScreen';
import RecordsScreen from './component.js';
import { auth, firebaseConfigured } from './config';
import { TABLES } from './table';

const Tab = createBottomTabNavigator();
const tabIcons = {
  patients: 'account-group-outline',
  medecins: 'stethoscope',
  specialites: 'medical-bag',
  cabinets: 'hospital-building',
  rendezvous: 'calendar-clock',
};

function ConfigurationScreen() {
  return (
    <View style={styles.centered}>
      <Text style={styles.mark}>M</Text>
      <Text style={styles.setupTitle}>Configuration Firebase requise</Text>
      <Text style={styles.setupText}>Copiez .env.example vers .env, renseignez les parametres Firebase, puis redemarrez Expo.</Text>
    </View>
  );
}

function LoadingScreen() {
  return <View style={styles.centered}><ActivityIndicator color="#176c59" size="large" /></View>;
}

function SignedInApp() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <AuthScreen />;

  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerStyle: { backgroundColor: '#f4f6f1', elevation: 0, shadowOpacity: 0, borderBottomWidth: 1, borderBottomColor: '#e5ebe4' },
          headerTintColor: '#18332f',
          headerTitleStyle: { fontWeight: '700' },
          tabBarActiveTintColor: '#176c59',
          tabBarInactiveTintColor: '#7b8882',
          tabBarStyle: { backgroundColor: '#ffffff', borderTopColor: '#e5ebe4', height: 66, paddingBottom: 8, paddingTop: 6, elevation: 10 },
          tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 1 },
          tabBarIcon: ({ color, size }) => <MaterialCommunityIcons color={color} name={tabIcons[route.name]} size={size} />,
          headerRight: () => (
            <Pressable accessibilityLabel="Se deconnecter" onPress={() => signOut(auth)} style={styles.logout}>
              <MaterialCommunityIcons color="#176c59" name="logout" size={19} />
              <Text style={styles.logoutText}>Sortir</Text>
            </Pressable>
          ),
        })}
      >
        {TABLES.map((table) => (
          <Tab.Screen
            component={RecordsScreen}
            initialParams={{ tableKey: table.key }}
            key={table.key}
            name={table.key}
            options={{ title: table.label, tabBarLabel: table.label }}
          />
        ))}
      </Tab.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <View style={styles.app}>
      <StatusBar style="dark" />
      {!firebaseConfigured ? <ConfigurationScreen /> : <AuthProvider><SignedInApp /></AuthProvider>}
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: '#f4f6f1' },
  centered: { flex: 1, backgroundColor: '#f4f6f1', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  mark: { width: 52, height: 52, borderRadius: 16, overflow: 'hidden', textAlign: 'center', textAlignVertical: 'center', color: '#ffffff', backgroundColor: '#176c59', fontSize: 24, fontWeight: '800', marginBottom: 18 },
  setupTitle: { color: '#18332f', fontSize: 20, fontWeight: '800', textAlign: 'center' },
  setupText: { color: '#697873', fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 9 },
  logout: { flexDirection: 'row', alignItems: 'center', gap: 5, marginRight: 14, padding: 6 },
  logoutText: { color: '#176c59', fontSize: 12, fontWeight: '700' },
});
