import { View, Text } from 'react-native';

export default function Boot() {
  return (
    <View className="flex-1 items-center justify-center bg-bg-canvas">
      <Text className="text-text-primary text-2xl font-bold">Life Ledger</Text>
      <Text className="text-text-secondary mt-2">Toolchain online.</Text>
    </View>
  );
}
