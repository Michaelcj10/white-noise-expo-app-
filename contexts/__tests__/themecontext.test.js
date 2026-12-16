import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, expect, it, jest } from '@jest/globals';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { ThemeProvider, useTheme } from '../themecontext';
import { useColorScheme } from '../../hooks/useColorScheme';

jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

let currentTheme;
let currentScheme;

function ThemeConsumer() {
  currentTheme = useTheme();
  currentScheme = useColorScheme();
  return null;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  currentTheme = undefined;
  currentScheme = undefined;
});

it('defaults to dark and keeps the color scheme in sync with the selected theme', async () => {
  let renderer;
  await act(async () => {
    renderer = create(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );
  });

  expect(currentTheme.themeMode).toBe('dark');
  expect(currentScheme).toBe('dark');

  await act(async () => currentTheme.toggleTheme());
  expect(currentScheme).toBe('light');
  expect(await AsyncStorage.getItem('theme')).toBe('light');

  await act(async () => renderer.unmount());
});

it('restores an explicitly saved light theme', async () => {
  await AsyncStorage.setItem('theme', 'light');
  let renderer;
  await act(async () => {
    renderer = create(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );
  });

  expect(currentTheme.themeMode).toBe('light');
  expect(currentScheme).toBe('light');

  await act(async () => renderer.unmount());
});
