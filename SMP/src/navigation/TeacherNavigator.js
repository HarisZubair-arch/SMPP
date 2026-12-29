// src/navigation/TeacherNavigator.js
// PURPOSE: Holds the teacher's 4 bottom tabs AND full-screen pages (Post Notice + Surveys)
import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';

// FROM src/screens/teacher: your 4 bottom-tab screens
import TeacherDashboard from '../screens/teacher/TeacherDashboard';
import TeacherProfile from '../screens/teacher/TeacherProfile';
import TeacherStudentDirectory from '../screens/teacher/TeacherStudentDirectory';
import TeacherNoticeBoard from '../screens/teacher/TeacherNoticeBoard';

// FROM src/screens/admin: reused directly so we don't duplicate code
// All 3 read session.user.id / session.user.role from AuthContext
import AdminPostNotice from '../screens/admin/AdminPostNotice';
import AdminCreateSurvey from '../screens/admin/AdminCreateSurvey';
import AdminSurveys from '../screens/admin/AdminSurveys';
import { COLORS } from '../theme';

// Tab = builds the bottom bar, Stack = opens full-screen pages on top of the tabs
const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

// The 4 bottom tabs (unchanged)
const TeacherTabs = () => (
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

// GOES TO App.js, which mounts this whole navigator after a teacher logs in
const TeacherNavigator = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    {/* First screen: the 4 bottom tabs above */}
    <Stack.Screen name="TeacherTabs" component={TeacherTabs} />

    {/* Full-screen pages opened via navigation.navigate(...)
        Calling navigation.goBack() returns to whichever screen opened them */}
    <Stack.Screen name="TeacherPostNotice" component={AdminPostNotice} />
    <Stack.Screen name="TeacherCreateSurvey" component={AdminCreateSurvey} />
    <Stack.Screen name="TeacherSurveys" component={AdminSurveys} />
  </Stack.Navigator>
);

export default TeacherNavigator;