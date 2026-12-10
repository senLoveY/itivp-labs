'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      const account = {
        type: Sequelize.INTEGER,
        references: { model: 'Users', key: 'id' },
        onDelete: 'SET NULL'
      };
      await query.createTable('Reports', {
        id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
        reporterId: account,
        moderatorId: account,
        targetType: { type: Sequelize.STRING(10), allowNull: false },
        targetId: { type: Sequelize.STRING(24), allowNull: false },
        tweetId: { type: Sequelize.INTEGER, allowNull: false },
        commentId: Sequelize.STRING(24),
        reason: { type: Sequelize.STRING(16), allowNull: false },
        excerpt: { type: Sequelize.TEXT, allowNull: false },
        status: { type: Sequelize.STRING(12), allowNull: false, defaultValue: 'pending' },
        resolvedAt: Sequelize.DATE,
        createdAt: { type: Sequelize.DATE, allowNull: false },
        updatedAt: { type: Sequelize.DATE, allowNull: false }
      }, { transaction });
      await query.addIndex('Reports', ['reporterId', 'targetType', 'targetId'], {
        name: 'reports_unique_pending',
        unique: true,
        where: { status: 'pending' },
        transaction
      });
      await query.addIndex('Reports', ['status', 'createdAt'], { transaction });
    });
  },

  async down(query) {
    await query.dropTable('Reports');
  }
};
