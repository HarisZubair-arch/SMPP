// src/navigation/TeacherNavigator.js
import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

// FROM the screens folder: the files you made in steps 2 and 3
import TeacherDashboard from '../screens/teacher/TeacherDashboard';
import TeacherProfile from '../screens/teacher/TeacherProfile';
import TeacherStudentDirectory from '../screens/teacher/TeacherStudentDirectory';
import TeacherNoticeBoard from '../screens/teacher/TeacherNoticeBoard';
import { COLORS } from '../theme';

// Tab is the tool that builds the bottom bar
const Tab = createBottomTabNavigator();

// GOES TO App.js (step 5), which opens this after a teacher logs in
const TeacherNavigator = () => (
  <Tab.Navigator
    screenOptions={{
      headerShown: false,                            // we draw our own green header
      tabBarActiveTintColor: COLORS.accentGreen,     // selected tab colour
      tabBarInactiveTintColor: COLORS.textSubtitle,  // other tab colour
    }}
  >
    <Tab.Screen
      name="Home"
      component={TeacherDashboard}
      options={{ tabBarIcon: () => <Text>🏠</Text> }}
    />

<Tab.Screen
  name="Notices"
  component={TeacherNoticeBoard}
  options={{ tabBarIcon: () => <Text>📋</Text> }}
/>

<Tab.Screen
  name="Students"
  component={TeacherStudentDirectory}
  options={{ tabBarIcon: () => <Text>🎓</Text> }}
/>

    <Tab.Screen
      name="Profile"
      component={TeacherProfile}
      options={{ tabBarIcon: () => <Text>👤</Text> }}
    />
  </Tab.Navigator>
);

export default TeacherNavigator;