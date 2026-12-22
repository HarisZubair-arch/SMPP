import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { COLORS } from '../theme';

// This only selects a photo on the phone. The form uploads it to the backend when submitted.
export default function NoticeImagePicker({ image, onChange }) {
  const chooseImage = async () => {
    try {
      // React Native CLI: use the native Android/iOS photo picker (not Expo APIs).
      const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        quality: 0.8,
      });

      if (result.didCancel) return;
      if (result.errorCode) {
        Alert.alert('Image picker error', result.errorMessage || 'Could not open the photo gallery.');
        return;
      }

      const asset = result.assets && result.assets[0];
      if (asset?.uri) onChange(asset);
    } catch (error) {
      Alert.alert('Image picker error', error.message || 'Could not choose an image.');
    }
  };

  return (
    <View style={styles.container}>
      {image ? <Image source={{ uri: image.uri }} style={styles.preview} /> : null}
      <TouchableOpacity style={styles.button} onPress={chooseImage}>
        <Text style={styles.buttonText}>{image ? 'Change image' : 'Choose image from gallery'}</Text>
      </TouchableOpacity>
      {image ? (
        <TouchableOpacity onPress={() => onChange(null)} style={styles.removeButton}>
          <Text style={styles.removeText}>Remove image</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  preview: { width: '100%', height: 180, borderRadius: 12, backgroundColor: COLORS.cardFill },
  button: { padding: 12, borderRadius: 10, backgroundColor: COLORS.lightGreen, alignItems: 'center' },
  buttonText: { color: COLORS.accentGreen, fontWeight: '700', fontSize: 13 },
  removeButton: { alignSelf: 'flex-start', paddingVertical: 4 },
  removeText: { color: COLORS.errorRed, fontSize: 12 },
});
