import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config';
import { TABLES } from '../table';
import { useAuth } from './AuthContext';

const palette = {
  ink: '#18332f',
  muted: '#697873',
  green: '#176c59',
  pale: '#edf4ee',
  line: '#dce5dc',
  paper: '#f4f6f1',
  white: '#ffffff',
  red: '#a53b36',
};

function recordLabel(record) {
  return [record.prenom, record.nom].filter(Boolean).join(' ') || record.nom || record.label || 'Sans nom';
}

function emptyValues(table) {
  return Object.fromEntries(table.fields.map((field) => [field.name, '']));
}

function pickerDate(field, value) {
  if (!value) return new Date();
  if (field.type === 'date') {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  const [hours, minutes] = value.split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes);
}

function pickerValue(field, date) {
  const pad = (value) => String(value).padStart(2, '0');
  if (field.type === 'date') {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function RecordsScreen({ route }) {
  const table = TABLES.find((item) => item.key === route.params.tableKey);
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [references, setReferences] = useState({});
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [editorVisible, setEditorVisible] = useState(false);
  const [choiceField, setChoiceField] = useState(null);
  const [pickerField, setPickerField] = useState(null);
  const [pickerSelection, setPickerSelection] = useState(new Date());
  const [editingId, setEditingId] = useState(null);
  const [values, setValues] = useState(emptyValues(table));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    const recordsQuery = query(collection(db, table.collection), where('ownerId', '==', user.uid));
    return onSnapshot(recordsQuery, (snapshot) => {
      setRecords(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
      setLoading(false);
      setErrorText('');
    }, () => {
      setLoading(false);
      setErrorText('Chargement impossible. Verifiez les regles Firestore et votre connexion.');
    });
  }, [table.collection, user.uid]);

  useEffect(() => {
    const referenceFields = table.fields.filter((field) => field.type === 'reference');
    const unsubscribers = referenceFields.map((field) => onSnapshot(
      query(collection(db, field.collection), where('ownerId', '==', user.uid)),
      (snapshot) => setReferences((current) => ({
        ...current,
        [field.name]: snapshot.docs.map((item) => ({ id: item.id, ...item.data() })),
      })),
    ));
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [table, user.uid]);

  const filteredRecords = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return records;
    return records.filter((record) => {
      const searchable = table.fields.map((field) => {
        if (field.type === 'reference') {
          return recordLabel((references[field.name] || []).find((item) => item.id === record[field.name]) || {});
        }
        return record[field.name] || '';
      }).join(' ').toLocaleLowerCase();
      return searchable.includes(term);
    });
  }, [records, references, search, table.fields]);

  function openCreate() {
    setEditingId(null);
    setValues(emptyValues(table));
    setErrorText('');
    setEditorVisible(true);
  }

  function openEdit(record) {
    setEditingId(record.id);
    setValues(Object.fromEntries(table.fields.map((field) => [field.name, record[field.name] == null ? '' : String(record[field.name])])));
    setErrorText('');
    setEditorVisible(true);
  }

  function getDisplayValue(field, value) {
    if (!value) return 'Non renseigne';
    if (field.type === 'reference') {
      return recordLabel((references[field.name] || []).find((item) => item.id === value) || {});
    }
    return String(value);
  }

  async function saveRecord() {
    const missing = table.fields.find((field) => field.required && !String(values[field.name] || '').trim());
    if (missing) {
      setErrorText(`Le champ « ${missing.label} » est obligatoire.`);
      return;
    }
    setSaving(true);
    setErrorText('');
    try {
      const data = Object.fromEntries(table.fields.map((field) => {
        const value = String(values[field.name] || '').trim();
        return [field.name, value || null];
      }));
      data.updatedAt = serverTimestamp();
      if (editingId) {
        await updateDoc(doc(db, table.collection, editingId), data);
      } else {
        data.ownerId = user.uid;
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, table.collection), data);
      }
      setEditorVisible(false);
    } catch {
      setErrorText('Enregistrement impossible. Verifiez les regles Firestore.');
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(record) {
    Alert.alert(
      'Supprimer cet element ?',
      'Cette action est definitive.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, table.collection, record.id));
              if (selectedId === record.id) setSelectedId(null);
            } catch {
              setErrorText('Suppression impossible. Verifiez les regles Firestore.');
            }
          },
        },
      ],
    );
  }

  function optionsFor(field) {
    if (field.type === 'reference') {
      return (references[field.name] || []).map((item) => ({ value: item.id, label: recordLabel(item) }));
    }
    return field.options.map((option) => ({ value: option, label: option }));
  }

  function renderField(field) {
    if (field.type === 'select' || field.type === 'reference') {
      const chosen = optionsFor(field).find((option) => option.value === values[field.name]);
      return (
        <Pressable key={field.name} onPress={() => setChoiceField(field)} style={styles.selector}>
          <Text style={chosen ? styles.selectorText : styles.placeholder}>{chosen?.label || 'Selectionner'}</Text>
          <Text style={styles.chevron}>⌄</Text>
        </Pressable>
      );
    }

    if (field.type === 'date' || field.type === 'time') {
      const selectedValue = values[field.name];
      return (
        <Pressable
          key={field.name}
          accessibilityRole="button"
          onPress={() => {
            setPickerSelection(pickerDate(field, selectedValue));
            setPickerField(field);
          }}
          style={styles.selector}
        >
          <Text style={selectedValue ? styles.selectorText : styles.placeholder}>
            {selectedValue || (field.type === 'date' ? 'Choisir une date' : 'Choisir une heure')}
          </Text>
          <MaterialCommunityIcons color={palette.green} name={field.type === 'date' ? 'calendar-outline' : 'clock-outline'} size={19} />
        </Pressable>
      );
    }

    const keyboardType = field.type === 'email' ? 'email-address' : field.type === 'tel' ? 'phone-pad' : 'default';
    return (
      <TextInput
        key={field.name}
        autoCapitalize={field.type === 'email' ? 'none' : 'sentences'}
        keyboardType={keyboardType}
        multiline={field.type === 'multiline'}
        onChangeText={(text) => setValues((current) => ({ ...current, [field.name]: text }))}
        placeholderTextColor="#97a49c"
        style={[styles.input, field.type === 'multiline' && styles.multiline]}
        value={values[field.name]}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.pageHeader}>
        <View>
          <Text style={styles.eyebrow}>GESTION DU CABINET</Text>
          <Text style={styles.title}>{table.label}</Text>
        </View>
        <View style={styles.count}><Text style={styles.countText}>{records.length}</Text></View>
      </View>
      <View style={styles.toolbar}>
        <View style={styles.searchBox}>
          <MaterialCommunityIcons color={palette.muted} name="magnify" size={20} />
          <TextInput
            onChangeText={setSearch}
            placeholder={`Rechercher ${table.label.toLocaleLowerCase()}`}
            placeholderTextColor="#87948e"
            style={styles.search}
            value={search}
          />
        </View>
        <Pressable accessibilityLabel={`Ajouter ${table.singular}`} onPress={openCreate} style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
          <MaterialCommunityIcons color={palette.white} name="plus" size={20} />
          <Text style={styles.addButtonText}>Ajouter</Text>
        </Pressable>
      </View>

      {errorText && !editorVisible ? <Text style={styles.errorBanner}>{errorText}</Text> : null}
      {loading ? (
        <View style={styles.loading}><ActivityIndicator color={palette.green} /></View>
      ) : filteredRecords.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>{search ? 'Aucun resultat' : 'Aucun element pour le moment'}</Text>
          <Text style={styles.emptyText}>{search ? 'Essayez un autre terme.' : `Ajoutez un ${table.singular} pour commencer.`}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
          {filteredRecords.map((record) => {
            const headingField = table.fields.find((field) => ['nom', 'prenom'].includes(field.name));
            const heading = headingField && recordLabel(record) !== 'Sans nom'
              ? recordLabel(record)
              : getDisplayValue(table.fields[0], record[table.fields[0].name]);
            const summary = table.fields.find((field) => !['nom', 'prenom'].includes(field.name));
            const expanded = selectedId === record.id;
            return (
              <View key={record.id} style={styles.recordCard}>
                <Pressable accessibilityRole="button" onPress={() => setSelectedId(expanded ? null : record.id)} style={styles.recordMain}>
                  <View style={styles.recordInitial}><Text style={styles.recordInitialText}>{heading.slice(0, 1).toUpperCase()}</Text></View>
                  <View style={styles.recordCopy}>
                    <Text numberOfLines={1} style={styles.recordTitle}>{heading}</Text>
                    <Text numberOfLines={1} style={styles.recordSubtitle}>{summary ? getDisplayValue(summary, record[summary.name]) : 'Voir les details'}</Text>
                  </View>
                  <Text style={styles.chevron}>{expanded ? '⌃' : '⌄'}</Text>
                </Pressable>
                {expanded ? (
                  <View style={styles.details}>
                    {table.fields.map((field) => (
                      <View key={field.name} style={styles.detailRow}>
                        <Text style={styles.detailLabel}>{field.label}</Text>
                        <Text style={styles.detailValue}>{getDisplayValue(field, record[field.name])}</Text>
                      </View>
                    ))}
                    <View style={styles.actions}>
                      <Pressable accessibilityLabel="Modifier" onPress={() => openEdit(record)} style={styles.secondaryButton}>
                        <MaterialCommunityIcons color={palette.green} name="pencil-outline" size={16} />
                        <Text style={styles.secondaryButtonText}>Modifier</Text>
                      </Pressable>
                      <Pressable accessibilityLabel="Supprimer" onPress={() => confirmDelete(record)} style={styles.deleteButton}>
                        <MaterialCommunityIcons color={palette.red} name="trash-can-outline" size={16} />
                        <Text style={styles.deleteButtonText}>Supprimer</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      )}

      <Modal animationType="slide" onRequestClose={() => setEditorVisible(false)} transparent visible={editorVisible}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
          <View style={styles.editor}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.eyebrow}>{editingId ? 'MODIFICATION' : 'NOUVELLE FICHE'}</Text><Text style={styles.modalTitle}>{editingId ? `Modifier ${table.singular}` : `Ajouter ${table.singular}`}</Text></View>
              <Pressable accessibilityLabel="Fermer" onPress={() => setEditorVisible(false)} style={styles.closeButton}>
                <MaterialCommunityIcons color={palette.ink} name="close" size={20} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
              {table.fields.map((field) => (
                <View key={field.name} style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{field.label}{field.required ? ' *' : ''}</Text>
                  {renderField(field)}
                </View>
              ))}
              {errorText ? <Text accessibilityRole="alert" style={styles.error}>{errorText}</Text> : null}
              <Pressable disabled={saving} onPress={saveRecord} style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, saving && styles.disabled]}>
                {saving ? <ActivityIndicator color={palette.white} /> : <Text style={styles.saveButtonText}>Enregistrer</Text>}
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal animationType="fade" onRequestClose={() => setPickerField(null)} transparent visible={Boolean(pickerField)}>
        <View style={styles.choiceBackdrop}>
          <View style={styles.pickerPanel}>
            <Text style={styles.modalTitle}>{pickerField?.label}</Text>
            {pickerField ? (
              <DateTimePicker
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                mode={pickerField.type}
                onChange={(event, selectedDate) => {
                  if (Platform.OS === 'android') {
                    if (event.type === 'set' && selectedDate) {
                      setValues((current) => ({ ...current, [pickerField.name]: pickerValue(pickerField, selectedDate) }));
                    }
                    setPickerField(null);
                    return;
                  }
                  if (selectedDate) setPickerSelection(selectedDate);
                }}
                value={pickerSelection}
              />
            ) : null}
            {Platform.OS === 'ios' ? (
              <Pressable
                onPress={() => {
                  setValues((current) => ({ ...current, [pickerField.name]: pickerValue(pickerField, pickerSelection) }));
                  setPickerField(null);
                }}
                style={styles.saveButton}
              >
                <Text style={styles.saveButtonText}>Confirmer</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal animationType="fade" onRequestClose={() => setChoiceField(null)} transparent visible={Boolean(choiceField)}>
        <View style={styles.choiceBackdrop}>
          <View style={styles.choicePanel}>
            <Text style={styles.modalTitle}>{choiceField?.label}</Text>
            <ScrollView style={styles.optionsList}>
              {choiceField && optionsFor(choiceField).map((option) => (
                <Pressable key={option.value} onPress={() => { setValues((current) => ({ ...current, [choiceField.name]: option.value })); setChoiceField(null); }} style={styles.optionRow}>
                  <Text style={styles.optionText}>{option.label}</Text>
                </Pressable>
              ))}
              {choiceField && optionsFor(choiceField).length === 0 ? <Text style={styles.emptyText}>Aucun choix disponible pour le moment.</Text> : null}
            </ScrollView>
            <Pressable onPress={() => { setValues((current) => ({ ...current, [choiceField.name]: '' })); setChoiceField(null); }} style={styles.clearChoice}><Text style={styles.secondaryButtonText}>Effacer la selection</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 960, alignSelf: 'center', backgroundColor: palette.paper, paddingHorizontal: 20, paddingTop: 20 },
  pageHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  eyebrow: { color: palette.green, fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 5 },
  title: { color: palette.ink, fontSize: 27, fontWeight: '800', letterSpacing: -0.4 },
  count: { minWidth: 44, height: 44, borderRadius: 14, backgroundColor: palette.pale, alignItems: 'center', justifyContent: 'center' },
  countText: { color: palette.green, fontWeight: '800' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  searchBox: { flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: palette.white, borderColor: palette.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
  search: { flex: 1, height: 46, padding: 0, color: palette.ink, fontSize: 14 },
  addButton: { height: 48, paddingHorizontal: 14, borderRadius: 12, backgroundColor: palette.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  addButtonText: { color: palette.white, fontSize: 13, fontWeight: '700' },
  list: { paddingBottom: 32, gap: 11 },
  recordCard: {
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: '#e5ebe4',
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: palette.ink,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  recordMain: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11, gap: 12 },
  recordInitial: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.pale },
  recordInitialText: { color: palette.green, fontSize: 16, fontWeight: '800' },
  recordCopy: { flex: 1 },
  recordTitle: { color: palette.ink, fontSize: 14, fontWeight: '700' },
  recordSubtitle: { color: palette.muted, fontSize: 12, marginTop: 4 },
  chevron: { color: palette.muted, fontSize: 20, paddingHorizontal: 4 },
  details: { borderTopWidth: 1, borderTopColor: palette.line, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, gap: 14 },
  detailLabel: { color: palette.muted, fontSize: 12, flex: 1 },
  detailValue: { color: palette.ink, fontSize: 12, fontWeight: '600', flex: 1.2, textAlign: 'right' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 9, marginTop: 8 },
  secondaryButton: { height: 36, paddingHorizontal: 11, borderRadius: 8, backgroundColor: palette.pale, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  secondaryButtonText: { color: palette.green, fontSize: 12, fontWeight: '700' },
  deleteButton: { height: 36, paddingHorizontal: 11, borderRadius: 8, backgroundColor: '#f9eeec', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  deleteButtonText: { color: palette.red, fontSize: 12, fontWeight: '700' },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, paddingBottom: 60 },
  emptyTitle: { color: palette.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: palette.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 7 },
  errorBanner: { color: palette.red, backgroundColor: '#f9eeec', padding: 11, borderRadius: 8, marginBottom: 10, fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(17, 36, 31, 0.42)', justifyContent: 'flex-end' },
  editor: { maxHeight: '92%', backgroundColor: palette.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 22, paddingHorizontal: 20 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14 },
  modalTitle: { color: palette.ink, fontSize: 19, fontWeight: '800' },
  closeButton: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.white },
  closeText: { color: palette.ink, fontSize: 25, lineHeight: 27 },
  form: { paddingBottom: 30 },
  fieldGroup: { marginBottom: 13 },
  fieldLabel: { color: palette.ink, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 46, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, borderRadius: 11, paddingHorizontal: 13, color: palette.ink },
  multiline: { minHeight: 86, paddingTop: 11, textAlignVertical: 'top' },
  selector: { height: 46, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.white, borderRadius: 11, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectorText: { color: palette.ink, fontSize: 14 },
  placeholder: { color: '#97a49c', fontSize: 14 },
  saveButton: { height: 48, borderRadius: 9, backgroundColor: palette.green, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  saveButtonText: { color: palette.white, fontWeight: '700' },
  error: { color: palette.red, fontSize: 12, marginBottom: 10 },
  choiceBackdrop: { flex: 1, backgroundColor: 'rgba(17, 36, 31, 0.38)', justifyContent: 'center', padding: 24 },
  choicePanel: { maxHeight: '75%', backgroundColor: palette.white, borderRadius: 14, padding: 18 },
  pickerPanel: { backgroundColor: palette.white, borderRadius: 14, padding: 18, alignItems: 'center' },
  optionsList: { marginTop: 10 },
  optionRow: { minHeight: 47, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: palette.line },
  optionText: { color: palette.ink, fontSize: 14 },
  clearChoice: { alignItems: 'center', paddingTop: 13 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.55 },
});
